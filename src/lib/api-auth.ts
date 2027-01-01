import "server-only";

import { io } from "next/cache";
import { headers } from "next/headers";
import { ApiError } from "@/lib/api-error";
import { auth } from "@/lib/auth";
import { can, isAccountBlocked, isRole, type Permission, type Role } from "@/lib/permissions";
import prisma from "@/lib/prisma";

async function getActiveUser(requestHeaders: Headers) {
    // Better Auth reads the clock, which Next doesn't allow while it prerenders a page
    await io();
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
    const { role } = user;
    if (isAccountBlocked(user) || !isRole(role)) throw new ApiError(403, "Forbidden");

    return { ...user, role };
}

// Any role can pass, so check the role too when an operation is only for some of them.
// Works with the web cookie and with "Authorization: Bearer" from mobile apps
export async function requireUser() {
    return getActiveUser(await headers());
}

type ActiveUser = Awaited<ReturnType<typeof getActiveUser>>;

function checkRole(user: ActiveUser, role: Role) {
    if (user.role !== role) throw new ApiError(403, "Forbidden");

    return user;
}

// At least one, so no admin route can forget to say what it needs
type NeededPermissions = [Permission, ...Permission[]];

function checkPermission(user: ActiveUser, anyOf: NeededPermissions) {
    if (!can(user.role, ...anyOf)) throw new ApiError(403, "Forbidden");

    return user;
}

export async function requireCustomer() {
    return checkRole(await requireUser(), "user");
}

// Staff with one of these permissions. The role is read on every request, so a change counts at once
export async function requireAdmin(...anyOf: NeededPermissions) {
    return checkPermission(await requireUser(), anyOf);
}

// A driver account made without a profile can't be given orders, so it has nothing to open here
async function checkDriver(user: ActiveUser) {
    checkRole(user, "driver");
    const profile = await prisma.driverProfile.findUnique({
        where: { userId: user.id },
        select: { userId: true },
    });
    if (!profile) throw new ApiError(403, "Forbidden");

    return user;
}

export async function requireDriver() {
    return checkDriver(await requireUser());
}

// For routes that change data. It uses the Bearer token or the cookie, never a mix of the two
async function requireMutation(check: (user: ActiveUser) => ActiveUser) {
    const requestHeaders = new Headers(await headers());

    if (/^bearer(\s|$)/i.test(requestHeaders.get("authorization") ?? "")) {
        // Better Auth ignores a bad token and tries the cookie, so take the cookie away.
        // Then only a token it has verified can get in
        requestHeaders.delete("cookie");
        return check(await getActiveUser(requestHeaders));
    }

    const user = check(await getActiveUser(requestHeaders));

    // A browser sends the cookie even when another site makes the request, so check who made it
    const origin = requestHeaders.get("origin");
    const context = await auth.$context;
    if (!origin || !context.isTrustedOrigin(origin)) throw new ApiError(403, "Forbidden");

    return user;
}

export const requireCustomerMutation = () => requireMutation((user) => checkRole(user, "user"));
export const requireAdminMutation = (...anyOf: NeededPermissions) =>
    requireMutation((user) => checkPermission(user, anyOf));
export const requireDriverMutation = async () =>
    checkDriver(await requireMutation((user) => checkRole(user, "driver")));
