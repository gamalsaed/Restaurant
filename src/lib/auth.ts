import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { admin, bearer, username } from "better-auth/plugins";
import { after } from "next/server";
import { z } from "zod";

import { sendPasswordResetEmail } from "@/lib/email";
import { isAccountBlocked, isRole, roles } from "@/lib/permissions";
import prisma from "@/lib/prisma";

// Same rules as the sign-up and account forms, for requests that skip the forms
const userSchema = z.looseObject({
    name: z.string().trim().min(3).optional(),
    phoneNumber: z.string().trim().regex(/^01[0125][0-9]{8}$/).optional(),
});

const checkUser = async (user: object) => {
    const { success, data } = userSchema.safeParse(user);
    if (!success) throw new APIError("BAD_REQUEST", { message: "Invalid name or phone number" });
    return { data };
};

// A sign-in can pass the checks just before the account is suspended or archived, and save its session
// just after. Looking again once the session is saved removes it
const dropBlockedSession = async ({ id, userId }: { id: string; userId: string }) => {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { banned: true, banExpires: true, archivedAt: true },
    });
    if (user && isAccountBlocked(user)) {
        await prisma.session.deleteMany({ where: { id, userId } });
        throw new APIError("FORBIDDEN", { message: "This account is no longer active" });
    }
};

// The admin plugin's endpoints that change an account. Customers and drivers have pages of their own,
// with rules it doesn't know about
const accountPaths = ["/admin/ban-user", "/admin/unban-user", "/admin/update-user"];
const rolePath = "/admin/set-role";

const forbid = (message: string): never => {
    throw new APIError("FORBIDDEN", { message });
};

// The admin plugin would also save several roles, as "user,admin"
const checkRoleValue = (role: unknown) => {
    if (role !== undefined && !isRole(role)) {
        throw new APIError("BAD_REQUEST", { message: "Invalid role" });
    }
};

// `role` and `banned` are the new ones, when the request changes them. Admins, and driver accounts
// without a profile, have no page of their own, so these endpoints still work for them
const checkAdminChange = async (
    path: string,
    userId: string,
    { role, banned }: { role?: unknown; banned?: unknown },
) => {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            role: true,
            driverProfile: {
                select: { _count: { select: { attempts: { where: { status: "ASSIGNED" } } } } },
            },
        },
    });
    if (!user) return;

    if (user.role === "user" && accountPaths.includes(path)) {
        forbid("Manage customer accounts from the customers page");
    }
    const profile = user.driverProfile;
    if (profile && user.role !== "admin") forbid("Manage driver accounts from the delivery pages");
    // An admin with an old driver profile has no driver page, but a delivery in hand still protects them
    if (banned && profile?._count.attempts) forbid("The account has a delivery in hand");
    // The driver role and a driver profile go together, or the account is only half a driver
    if (role !== undefined && (role === "driver") !== (profile !== null)) {
        forbid("The driver role can't be given or taken away");
    }
};

// Runs when a session is about to be saved, so only after the password was checked
const checkBeforeSession = async ({ userId }: { userId: string }) => {
    // The admin plugin clears an ended temporary ban without checking again as it writes, so it could undo
    // a suspension saved just before. Clearing it here, only if it has really ended, leaves it nothing to write
    await prisma.user.updateMany({
        where: { id: userId, archivedAt: null, banned: true, banExpires: { lt: new Date() } },
        data: { banned: false, banReason: null, banExpires: null },
    });

    // The admin plugin doesn't know about archived accounts. Refusing here also keeps their ban as it was
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { archivedAt: true } });
    if (user?.archivedAt) {
        throw new APIError("FORBIDDEN", { message: "This account is no longer active" });
    }
};

// A plugin only so it runs before the admin plugin's own check. Keep it above admin() in "plugins"
const accountRules = {
    id: "account-rules",
    init: () => ({
        options: { databaseHooks: { session: { create: { before: checkBeforeSession } } } },
    }),
} satisfies BetterAuthPlugin;

export const auth = betterAuth({
    database: prismaAdapter(prisma, {
        provider: "postgresql",
    }),

    baseURL: process.env.BETTER_AUTH_URL,

    // Columns we added to the User table ourselves
    user: {
        additionalFields: {
            phoneNumber: { type: "string", required: false },
        },
    },

    // Runs before saving a new user or a change to one
    databaseHooks: {
        user: {
            create: {
                before: async (user, ctx) => {
                    // Only an admin picks a role. Signing up always makes a customer
                    const role = ctx?.path === "/admin/create-user" ? user.role : "user";
                    checkRoleValue(role);
                    // Drivers are made from the delivery page, with their profile
                    if (role === "driver") forbid("Create drivers from the delivery page");
                    return checkUser({ ...user, role });
                },
            },
            update: {
                before: async (user, ctx) => {
                    checkRoleValue(user.role);
                    // The restaurant keeps drivers' names, phones and usernames, from the delivery pages
                    if (ctx?.path === "/update-user" && ctx.context.session?.user.role === "driver") {
                        forbid("The restaurant manages driver details");
                    }
                    if (ctx && [...accountPaths, rolePath].includes(ctx.path)) {
                        await checkAdminChange(ctx.path, ctx.body.userId, {
                            role: user.role,
                            banned: user.banned,
                        });
                    }
                    return checkUser(user);
                },
            },
        },
        session: {
            create: { after: dropBlockedSession },
        },
    },

    emailAndPassword: {
        enabled: true,

        minPasswordLength: 8,
        maxPasswordLength: 128,

        resetPasswordTokenExpiresIn: 60 * 30,
        revokeSessionsOnPasswordReset: true,

        sendResetPassword: async ({ user, url }) => {
            after(async () => {
                try {
                    await sendPasswordResetEmail(user.email, url);
                } catch (error) {
                    console.error("Password reset email delivery failed", error);
                }
            });
        },
    },
    trustedOrigins: ["http://localhost:3000"],

    plugins: [
        username(),
        accountRules,
        admin({ roles }),
        // For mobile apps. Only the signed token works, not the raw one saved in the database
        bearer({ requireSignature: true }),
    ],
    disabledPaths: [
        // It would tell anyone which driver usernames exist
        "/is-username-available",
        // Nothing uses these. Customers are never deleted, admins don't manage passwords,
        // and signing in as someone else would skip every account rule
        "/admin/remove-user",
        "/admin/set-user-password",
        "/admin/impersonate-user",
    ],
});