import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { after } from "next/server";
import { z } from "zod";

import { sendPasswordResetEmail } from "@/lib/email";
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
            update: { before: checkUser },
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
});