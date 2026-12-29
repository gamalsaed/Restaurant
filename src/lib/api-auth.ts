import "server-only";

import { headers } from "next/headers";
import { ApiError } from "@/lib/api-error";
import { auth } from "@/lib/auth";
import { isAccountBlocked } from "@/lib/permissions";
import prisma from "@/lib/prisma";

// Any role can pass, so check the role too when an operation is only for some of them.
// Works with the web cookie and with "Authorization: Bearer" from mobile apps
export async function requireUser() {
    const session = await auth.api.getSession({ headers: await headers() });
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

export async function requireCustomer() {
    const user = await requireUser();
    // Better Auth saves several roles as "user,admin"
    if (!user.role?.split(",").includes("user")) throw new ApiError(403, "Forbidden");

    return user;
}

export async function requireAdmin() {
    const user = await requireUser();
    if (!user.role?.split(",").includes("admin")) throw new ApiError(403, "Forbidden");

    return user;
}
