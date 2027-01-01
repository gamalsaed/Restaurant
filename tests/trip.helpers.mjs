// Shared steps for the multi-order delivery tests. Everything goes through the real routes
import assert from "node:assert/strict";
import { address } from "./driver.helpers.mjs";
import { addOrder, orderAction, prisma, send, signUp } from "./helpers.mjs";
import { load } from "./setup.mjs";

const tripApi = "app/api/admin/delivery-trips/[tripId]";
const tripRoute = await load(`${tripApi}/route.ts`);
const dispatchRoute = await load(`${tripApi}/dispatch/route.ts`);
const withdrawRoute = await load("app/api/admin/orders/[orderId]/withdraw-assignment/route.ts");

const headersOf = (user) => user?.cookie ?? {};

export const addAdmin = () => signUp({ role: "admin", name: "Maryam" });

// An accepted order with no driver yet. The delivery fee is always 20 of the total
export const addReadyOrder = (customerId, total = 120, data = {}) =>
    addOrder(customerId, {
        status: "IN_PROGRESS",
        customerName: "Mona Customer",
        customerPhone: "01112223334",
        subtotal: total - 20,
        total,
        deliveryAddress: { create: address },
        ...data,
    });

export const assign = (admin, orderId, driverId, options = {}) =>
    orderAction("assign", orderId, { headers: admin.cookie, body: { driverId }, ...options });

// A new order for each total, all given to the driver one after the other
export async function addTrip(admin, customerId, driver, totals = [120]) {
    const orders = [];
    for (const total of totals) {
        const order = await addReadyOrder(customerId, total);
        const response = await assign(admin, order.id, driver.id);
        assert.equal(response.status, 200, JSON.stringify(response.data));
        const { id: attemptId, tripId } = response.data.data.deliveryAttempt;
        orders.push({ ...order, attemptId, tripId });
    }
    return { id: orders[0].tripId, orders, attemptIds: orders.map(({ attemptId }) => attemptId) };
}

export const getTrip = (user, tripId, options = {}) =>
    send(tripRoute, "GET", `/admin/delivery-trips/${tripId}`, { headers: headersOf(user), params: { tripId }, ...options });

export const dispatch = (user, tripId, expectedAttemptIds, options = {}) =>
    send(dispatchRoute, "POST", `/admin/delivery-trips/${tripId}/dispatch`, {
        headers: headersOf(user), body: { expectedAttemptIds }, params: { tripId }, ...options,
    });

export async function addDispatchedTrip(admin, customerId, driver, totals) {
    const trip = await addTrip(admin, customerId, driver, totals);
    const response = await dispatch(admin, trip.id, trip.attemptIds);
    assert.equal(response.status, 200, JSON.stringify(response.data));
    return trip;
}

export const withdraw = (user, order, body = {}, options = {}) =>
    send(withdrawRoute, "POST", `/admin/orders/${order.id}/withdraw-assignment`, {
        headers: headersOf(user),
        body: { expectedAttemptId: order.attemptId, expectedTripId: order.tripId, ...body },
        params: { orderId: order.id },
        ...options,
    });

export const replaceOne = (admin, order, driverId, body = {}) =>
    orderAction("replace-driver", order.id, {
        headers: admin.cookie, body: { driverId, expectedAttemptId: order.attemptId, ...body },
    });

// Every order still in the trip goes to the other driver
export const replaceAll = (admin, order, driverId, expectedTripAttemptIds, body = {}) =>
    replaceOne(admin, order, driverId, { expectedTripAttemptIds, ...body });

const byId = { orderBy: { id: "asc" } };

// Everything a delivery operation can write
export const snapshot = async () =>
    JSON.stringify(
        await Promise.all([
            prisma.order.findMany(byId), prisma.deliveryTrip.findMany(byId), prisma.deliveryAttempt.findMany(byId),
            prisma.orderEvent.findMany(byId), prisma.notification.findMany(byId),
        ]),
    );

// A refused request must leave no trace
export async function refused(request, status, code) {
    const before = await snapshot();
    const response = await request();
    assert.equal(response.status, status, JSON.stringify(response.data));
    if (code) assert.equal(response.data.code, code);
    assert.equal(await snapshot(), before);
    return response;
}

// Who was told what about these orders, one line each
export async function told(orders) {
    const rows = await prisma.notification.findMany({
        where: { event: { orderId: { in: orders.map(({ id }) => id) } } },
        select: { type: true, recipientId: true, event: { select: { orderId: true } } },
    });
    return rows.map(({ type, recipientId, event }) => `${type} ${recipientId} ${event.orderId}`).sort();
}

export const statusOf = async (orders) => {
    const rows = await prisma.order.findMany({ where: { id: { in: orders.map(({ id }) => id) } } });
    return orders.map(({ id }) => rows.find((row) => row.id === id).status);
};

export const tripOf = (id) => prisma.deliveryTrip.findUnique({ where: { id } });

// What an order costs and whether it was paid
export const moneyOf = async (orders) =>
    (await prisma.order.findMany({ where: { id: { in: orders.map(({ id }) => id) } }, ...byId }))
        .map(({ id, subtotal, deliveryFee, total, paymentMethod, paymentStatus }) =>
            [id, String(subtotal), String(deliveryFee), String(total), paymentMethod, paymentStatus]);

// What must be true for the whole database after anything, also after refused and competing requests
export async function checkInvariants() {
    const trips = await prisma.deliveryTrip.findMany({ include: { attempts: true } });
    const open = trips.filter(({ status }) => status === "PREPARING" || status === "ON_THE_WAY");
    assert.equal(new Set(open.map(({ driverId }) => driverId)).size, open.length, "one open trip per driver");
    for (const trip of trips) {
        const active = trip.attempts.filter(({ status }) => status === "ASSIGNED").length;
        assert.ok(trip.attempts.every(({ driverId }) => driverId === trip.driverId), "a trip has one driver");
        if (trip.status === "COMPLETED" || trip.status === "CANCELLED") assert.equal(active, 0, "a finished trip has no active order");
        else assert.ok(active > 0, "an open trip has an order");
    }

    const orders = await prisma.order.findMany({ include: { attempts: { include: { trip: true } } } });
    for (const { status, attempts } of orders) {
        const active = attempts.filter((attempt) => attempt.status === "ASSIGNED");
        assert.ok(active.length <= 1, "one active delivery per order");
        assert.equal(new Set(attempts.map(({ attemptNumber }) => attemptNumber)).size, attempts.length, "numbers aren't repeated");
        // A delivery without a trip left as soon as it was made
        if (active.length) assert.equal(status, active[0].trip?.status === "PREPARING" ? "IN_PROGRESS" : "OUT_FOR_DELIVERY");
        else if (attempts.length) assert.notEqual(status, "OUT_FOR_DELIVERY", "an order on the way has a delivery");
    }
}
