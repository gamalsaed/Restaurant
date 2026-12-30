import { adminAc, userAc } from "better-auth/plugins/admin/access";
import type { Prisma } from "@/generated/prisma/client";

// An ended ban doesn't count. Better Auth clears it from the database at the next sign-in
export function isAccountBlocked(
    account: {
        banned: boolean | null;
        banExpires: Date | null;
        archivedAt: Date | null;
    },
    // Pass the time a query used, so both say the same about a ban that is just ending
    now = Date.now(),
) {
    const banEnded = account.banExpires !== null && account.banExpires.getTime() < now;
    return account.archivedAt !== null || (account.banned === true && !banEnded);
}

// user = customer. A driver has no admin-plugin permissions, same as a customer.
export const roles = { user: userAc, driver: userAc, admin: adminAc };

// The same question as withRole, about an account that was already read
export const hasRole = (role: unknown, name: keyof typeof roles) =>
    typeof role === "string" && role.split(",").includes(name);

// Has this role. Better Auth saves several roles as "user,driver", and a plain "contains"
// would also match "non_driver"
export const withRole = (role: keyof typeof roles) =>
    ({
        OR: [
            { role },
            { role: { startsWith: `${role},` } },
            { role: { endsWith: `,${role}` } },
            { role: { contains: `,${role},` } },
        ],
    }) satisfies Prisma.UserWhereInput;

// The ban rule of isAccountBlocked for a database query. Every account matches exactly one of these two
export const withoutActiveBan = (now = new Date()) =>
    ({
        OR: [{ banned: null }, { banned: false }, { banExpires: { lt: now } }],
    }) satisfies Prisma.UserWhereInput;

export const withActiveBan = (now = new Date()) =>
    ({
        banned: true,
        OR: [{ banExpires: null }, { banExpires: { gte: now } }],
    }) satisfies Prisma.UserWhereInput;

// Has this role, and isn't blocked
export const activeWithRole = (role: keyof typeof roles) =>
    ({
        AND: withRole(role),
        archivedAt: null,
        ...withoutActiveBan(),
    }) satisfies Prisma.UserWhereInput;
