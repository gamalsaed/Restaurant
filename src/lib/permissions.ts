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

// user = customer, admin = the owner. Only the owner has admin-plugin permissions.
export const roles = {
    user: userAc,
    driver: userAc,
    admin: adminAc,
    manager: userAc,
    cashier: userAc,
    menu_manager: userAc,
    accountant: userAc,
};

export type Role = keyof typeof roles;

// An account has exactly one of these, anything else gets no access. The database checks it too
export const isRole = (role: unknown): role is Role =>
    typeof role === "string" && Object.hasOwn(roles, role);

// The roles that work in the admin pages
export const staffRoles = [
    "admin",
    "manager",
    "cashier",
    "menu_manager",
    "accountant",
] as const satisfies readonly Role[];

export type StaffRole = (typeof staffRoles)[number];

export const isStaffRole = (role: unknown): role is StaffRole =>
    staffRoles.some((staffRole) => staffRole === role);

// What the admin pages and APIs ask for. A new one belongs to nobody until it is added to a role below
export const permissions = [
    "orders.view",
    // Accept, reject, and give an order to a driver
    "orders.process",
    // Cancel an accepted order, and close a failed delivery
    "orders.cancel",
    "customers.manage",
    "drivers.manage",
    "menu.manage",
    "coupons.manage",
    // Everything saved there shows on the home page right away
    "home.manage",
    "reports.view",
    "reports.export",
    "settings.manage",
    "staff.manage",
    // Who changed what, everyone's
    "activity.view",
] as const;

export type Permission = (typeof permissions)[number];

export const rolePermissions: Record<StaffRole, readonly Permission[]> = {
    admin: permissions,
    manager: [
        "orders.view",
        "orders.process",
        "orders.cancel",
        "customers.manage",
        "drivers.manage",
        "menu.manage",
        "coupons.manage",
        "home.manage",
        "reports.view",
        "reports.export",
        "settings.manage",
    ],
    cashier: ["orders.view", "orders.process"],
    menu_manager: ["menu.manage"],
    accountant: ["reports.view", "reports.export"],
};

// One of the permissions is enough. None asked for, or an unknown one, is a no for everyone
export const can = (role: unknown, ...anyOf: Permission[]) =>
    isStaffRole(role) && anyOf.some((permission) => rolePermissions[role].includes(permission));

// New orders and how deliveries ended go to who sees orders, stopped combos to who manages the menu
export const notificationPermissions = ["orders.view", "menu.manage"] as const satisfies readonly Permission[];

// The first page after signing in. Each role must be allowed to open its own
const homes: Record<Exclude<Role, "user">, string> = {
    admin: "/admin",
    manager: "/admin",
    cashier: "/admin",
    menu_manager: "/admin/menu",
    accountant: "/admin/overview",
    driver: "/driver",
};

// undefined for a customer, they go to the home page
export const getHome = (role: unknown) =>
    isRole(role) && role !== "user" ? homes[role] : undefined;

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
export const activeWithRole = (role: Role) =>
    ({
        role,
        archivedAt: null,
        ...withoutActiveBan(),
    }) satisfies Prisma.UserWhereInput;

// Staff who may do this, and aren't blocked
export const activeStaffWith = (permission: Permission) =>
    ({
        role: { in: staffRoles.filter((role) => can(role, permission)) },
        archivedAt: null,
        ...withoutActiveBan(),
    }) satisfies Prisma.UserWhereInput;
