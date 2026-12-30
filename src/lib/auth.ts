import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { admin, bearer, username } from "better-auth/plugins";
import { after } from "next/server";
import { z } from "zod";

import { sendPasswordResetEmail } from "@/lib/email";
import { isAccountBlocked, roles } from "@/lib/permissions";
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

// These change an account in ways the admin's customer pages have their own rules for.
// Drivers and admins have no such pages, so for them they still work
const customerRulePaths = ["/admin/ban-user", "/admin/unban-user", "/admin/update-user"];

const refuseForCustomers = async (userId: string) => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (user?.role === "user") {
        throw new APIError("FORBIDDEN", { message: "Manage customer accounts from the customers page" });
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
            create: { before: checkUser },
            update: {
                before: async (user, ctx) => {
                    if (ctx && customerRulePaths.includes(ctx.path)) await refuseForCustomers(ctx.body.userId);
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