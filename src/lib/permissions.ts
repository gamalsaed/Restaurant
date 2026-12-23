import { adminAc, userAc } from "better-auth/plugins/admin/access";

// user = customer. A driver has no admin-plugin permissions, same as a customer.
export const roles = { user: userAc, driver: userAc, admin: adminAc };