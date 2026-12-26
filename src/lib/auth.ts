import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { after } from "next/server";

import { sendPasswordResetEmail } from "@/lib/email";
import prisma from "@/lib/prisma";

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