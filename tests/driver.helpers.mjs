import { addOrder, prisma, send, signUp } from "./helpers.mjs";
import { load } from "./setup.mjs";

const api = "app/api/driver";
const routes = {
    me: await load(`${api}/me/route.ts`),
    availability: await load(`${api}/availability/route.ts`),
    orders: await load(`${api}/orders/route.ts`),
    order: await load(`${api}/orders/[attemptId]/route.ts`),
    deliver: await load(`${api}/orders/[attemptId]/deliver/route.ts`),
    fail: await load(`${api}/orders/[attemptId]/fail/route.ts`),
    history: await load(`${api}/history/route.ts`),
    notifications: await load(`${api}/notifications/route.ts`),
};

export async function addDriver(data, profile) {
    const user = await signUp({ role: "driver", ...data });
    await prisma.driverProfile.create({ data: { userId: user.id, ...profile } });
    return user;
}

export const address = {
    formattedAddress: "12 Test Street", latitude: 30.044421, longitude: 31.235712, buildingNumber: "12", floor: "3",
    apartment: "7", landmark: "Next to the pharmacy", deliveryNotes: "Ring twice", zoneName: "Downtown",
};

// An order the driver has in hand, with its attempt's id
export async function addOnTheWay(customerId, driver, adminId, data = {}) {
    const order = await addOrder(customerId, {
        status: "OUT_FOR_DELIVERY",
        customerName: "Mona Customer",
        customerPhone: "01112223334",
        deliveryAddress: { create: address },
        attempts: { create: { attemptNumber: 1, driverId: driver.id, assignedById: adminId } },
        ...data,
    });
    const { id } = await prisma.deliveryAttempt.findFirst({ where: { orderId: order.id, driverId: driver.id } });
    return { ...order, attemptId: id };
}

const headersOf = (user) => user?.cookie ?? {};
export const get = (name, user, query = "", options = {}) =>
    send(routes[name], "GET", `/driver/${name}${query}`, { headers: headersOf(user), ...options });
export const setAvailability = (user, body, options = {}) =>
    send(routes.availability, "PATCH", "/driver/availability", { headers: headersOf(user), body, ...options });
export const markRead = (user, id, options = {}) =>
    send(routes.notifications, "PATCH", `/driver/notifications?id=${id}`, { headers: headersOf(user), ...options });
export const openOrder = (user, attemptId, options = {}) =>
    send(routes.order, "GET", `/driver/orders/${attemptId}`, { headers: headersOf(user), params: { attemptId }, ...options });
export const deliver = (user, attemptId, options = {}) =>
    send(routes.deliver, "POST", `/driver/orders/${attemptId}/deliver`, { headers: headersOf(user), body: { cashCollected: true }, params: { attemptId }, ...options });
export const fail = (user, attemptId, options = {}) =>
    send(routes.fail, "POST", `/driver/orders/${attemptId}/fail`, { headers: headersOf(user), body: { reason: "NO_ANSWER" }, params: { attemptId }, ...options });
