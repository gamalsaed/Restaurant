import { adminAc, userAc } from "better-auth/plugins/admin/access";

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