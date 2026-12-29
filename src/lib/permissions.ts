import { adminAc, userAc } from "better-auth/plugins/admin/access";
import type { Prisma } from "@/generated/prisma/client";

// An ended ban doesn't count. Better Auth clears it from the database at the next sign-in
export function isAccountBlocked(account: {
    banned: boolean | null;
    banExpires: Date | null;
    archivedAt: Date | null;
}) {
    const banEnded = account.banExpires !== null && account.banExpires.getTime() < Date.now();
    return account.archivedAt !== null || (account.banned === true && !banEnded);
}

// user = customer. A driver has no admin-plugin permissions, same as a customer.
export const roles = { user: userAc, driver: userAc, admin: adminAc };

// The same rules for a database query: has this role, and isn't blocked.
// Better Auth saves several roles as "user,driver". A plain "contains" would also match "non_driver"
export const activeWithRole = (role: keyof typeof roles) =>
    ({
        AND: {
            OR: [
                { role },
                { role: { startsWith: `${role},` } },
                { role: { endsWith: `,${role}` } },
                { role: { contains: `,${role},` } },
            ],
        },
        archivedAt: null,
        OR: [{ banned: null }, { banned: false }, { banExpires: { lt: new Date() } }],
    }) satisfies Prisma.UserWhereInput;
