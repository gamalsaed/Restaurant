// Calls the admin customer routes. Not a test file itself
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma, send } from "./helpers.mjs";
import { load } from "./setup.mjs";

const api = "app/api/admin/customers";
const listRoute = await load(`${api}/route.ts`);
const customerRoute = await load(`${api}/[customerId]/route.ts`);
const ordersRoute = await load(`${api}/[customerId]/orders/route.ts`);
const actionRoutes = {
    suspend: await load(`${api}/[customerId]/suspend/route.ts`),
    reactivate: await load(`${api}/[customerId]/reactivate/route.ts`),
    archive: await load(`${api}/[customerId]/archive/route.ts`),
    restore: await load(`${api}/[customerId]/restore/route.ts`),
};
export const actions = Object.keys(actionRoutes);

// The id goes in as Next.js gives it, already decoded
const path = (id) => `/admin/customers/${encodeURIComponent(id)}`;
const withId = (id, options) => ({ ...options, params: { customerId: id } });

export const listCustomers = (query, options) => send(listRoute, "GET", `/admin/customers${query}`, options);
export const getCustomer = (id, options) => send(customerRoute, "GET", path(id), withId(id, options));
export const editCustomer = (id, options) => send(customerRoute, "PATCH", path(id), withId(id, options));
export const customerOrders = (id, query = "", options) =>
    send(ordersRoute, "GET", `${path(id)}/orders${query}`, withId(id, options));
export const accountAction = (action, id, options) =>
    send(actionRoutes[action], "POST", `${path(id)}/${action}`, withId(id, options));

export const assertPrivate = ({ headers }) => assert.equal(headers.get("cache-control"), "private, no-store");

// What an admin has in front of them when the dialog opens
export async function review(id, headers) {
    const { status, data } = await getCustomer(id, { headers });
    assert.equal(status, 200);
    const { version, accountStatus, suspension } = data.data;
    return { version, status: accountStatus, isSuspended: suspension !== null };
}

export const actionBody = (action, expected, reason = "Fake orders") => ({
    expected,
    ...(action === "suspend" && { reason }),
});

// Reviews the account and confirms right away
export async function change(action, id, headers) {
    const body = actionBody(action, await review(id, headers));
    return accountAction(action, id, { headers, body });
}

let count = 0;
// Saved straight to the database, for customers who don't have to sign in
export const addCustomer = (data = {}) =>
    prisma.user.create({
        data: { id: randomUUID(), name: "Test Customer", email: `direct${++count}@customers.test`, ...data },
    });

// Everything an account action or an edit must leave alone, and the account itself
export async function snapshot(customerId) {
    const byId = { orderBy: { id: "asc" } };
    return JSON.parse(
        JSON.stringify(
            await Promise.all([
                prisma.user.findUnique({ where: { id: customerId } }),
                prisma.session.findMany({ where: { userId: customerId }, ...byId }),
                prisma.order.findMany({
                    where: { customerId },
                    ...byId,
                    include: { attempts: byId, events: byId, items: byId, deliveryAddress: true },
                }),
                prisma.address.findMany({ where: { customerId }, ...byId }),
            ]),
        ),
    );
}
