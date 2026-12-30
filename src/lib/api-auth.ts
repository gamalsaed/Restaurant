import "server-only";

import { headers } from "next/headers";
import { ApiError } from "@/lib/api-error";
import { auth } from "@/lib/auth";
import { isAccountBlocked } from "@/lib/permissions";
import prisma from "@/lib/prisma";

async function getActiveUser(requestHeaders: Headers) {
    const session = await auth.api.getSession({ headers: requestHeaders });
    if (!session) throw new ApiError(401, "Unauthorized");

    // Read it again on every request, so a ban or archive also stops sessions that are already open
    const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: {
            id: true,
            name: true,
            email: true,
            phoneNumber: true,
            role: true,
            banned: true,
            banExpires: true,
            archivedAt: true,
        },
    });
    if (!user) throw new ApiError(401, "Unauthorized");
    if (isAccountBlocked(user)) throw new ApiError(403, "Forbidden");

    return user;
}

// Any role can pass, so check the role too when an operation is only for some of them.
// Works with the web cookie and with "Authorization: Bearer" from mobile apps
export async function requireUser() {
    return getActiveUser(await headers());
}

export async function requireCustomer() {
    const user = await requireUser();
    // Better Auth saves several roles as "user,admin"
    if (!user.role?.split(",").includes("user")) throw new ApiError(403, "Forbidden");

    return user;
}

function checkAdmin<T extends { role: string | null }>(user: T) {
    if (!user.role?.split(",").includes("admin")) throw new ApiError(403, "Forbidden");

    return user;
}

export async function requireAdmin() {
    return checkAdmin(await requireUser());
}

// For admin routes that change data. It uses the Bearer token or the cookie, never a mix of the two
export async function requireAdminMutation() {
    const requestHeaders = new Headers(await headers());

    if (/^bearer(\s|$)/i.test(requestHeaders.get("authorization") ?? "")) {
        // Better Auth ignores a bad token and tries the cookie, so take the cookie away.
        // Then only a token it has verified can get in
        requestHeaders.delete("cookie");
        return checkAdmin(await getActiveUser(requestHeaders));
    }

    const admin = checkAdmin(await getActiveUser(requestHeaders));

    // A browser sends the cookie even when another site makes the request, so check who made it
    const origin = requestHeaders.get("origin");
    const context = await auth.$context;
    if (!origin || !context.isTrustedOrigin(origin)) throw new ApiError(403, "Forbidden");

    return admin;
}
