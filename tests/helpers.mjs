import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import { load, requestHeaders } from "./setup.mjs";

export const { default: prisma } = await load("lib/prisma.ts");
const authRoute = await load("app/api/auth/[...all]/route.ts");
const addressRoute = await load("app/api/address/route.ts");
const notificationsRoute = await load("app/api/notifications/route.ts");
const adminOrdersRoute = await load("app/api/admin/orders/route.ts");
const adminOrderDetailsRoute = await load("app/api/admin/orders/[orderId]/route.ts");
const orderActionRoutes = {
    accept: await load("app/api/admin/orders/[orderId]/accept/route.ts"),
    reject: await load("app/api/admin/orders/[orderId]/reject/route.ts"),
    cancel: await load("app/api/admin/orders/[orderId]/cancel/route.ts"),
    "close-failure": await load("app/api/admin/orders/[orderId]/close-failure/route.ts"),
    assign: await load("app/api/admin/orders/[orderId]/assign/route.ts"),
    reassign: await load("app/api/admin/orders/[orderId]/reassign/route.ts"),
    "replace-driver": await load("app/api/admin/orders/[orderId]/replace-driver/route.ts"),
};
const driverOptionsRoute = await load("app/api/admin/orders/[orderId]/driver-options/route.ts");
const ordersRoute = await load("app/api/orders/route.ts");
const deliveryOptionsRoute = await load("app/api/admin/delivery-options/route.ts");
const adminCategoriesRoute = await load("app/api/admin/categories/route.ts");
const categoryStatusRoute = await load("app/api/admin/categories/[categoryId]/status/route.ts");
const adminProductsRoute = await load("app/api/admin/products/route.ts");
const adminProductRoute = await load("app/api/admin/products/[productId]/route.ts");
const newPublishedProductRoute = await load("app/api/admin/products/publish/route.ts");
const productExtrasRoute = await load("app/api/admin/products/extras/route.ts");
const productImagesRoute = await load("app/api/admin/products/images/route.ts");
const productActionRoutes = {
    "verify-price": await load("app/api/admin/products/[productId]/verify-price/route.ts"),
    publish: await load("app/api/admin/products/[productId]/publish/route.ts"),
    archive: await load("app/api/admin/products/[productId]/archive/route.ts"),
    "combo-stop": await load("app/api/admin/products/[productId]/combo-stop/route.ts"),
    "link-all": await load("app/api/admin/products/[productId]/link-all/route.ts"),
};
const adminReportsRoute = await load("app/api/admin/reports/route.ts");
const reportExportRoute = await load("app/api/admin/reports/export/route.ts");
const customer = "app/[locale]/(customer)";
export const accountActions = await load(`${customer}/account/addresses/_actions/address.actions.ts`);
export const addressService = await load("shared/_services/address.service.ts");
export const addressActions = await load("shared/_actions/address.actions.ts");
export const notificationActions = await load("features/notifications/_actions/notification.actions.ts");
export const checkoutActions = await load(`${customer}/checkout/_actions/checkout.actions.ts`);

export const password = "test-password-1";
export const place = { label: "Home", formattedAddress: "12 Test Street", latitude: 5, longitude: 5 };
export const details = { buildingNumber: "", floor: "", apartment: "", landmark: "", deliveryNotes: "" };
let count = 0;

export async function send(route, method, url, { headers = {}, body, text, params } = {}) {
    const request = new NextRequest(`http://localhost:3000/api${url}`, {
        method,
        headers: { ...(body && { "content-type": "application/json" }), ...headers },
        // text goes out as it is, without a content type of its own
        body: text ?? (body && JSON.stringify(body)),
    });
    const response = await requestHeaders.run(request.headers, () => route[method](request, { params: Promise.resolve(params) }));
    // Better Auth answers unknown paths with plain text
    const data = await response.json().catch(() => null);
    return { status: response.status, headers: response.headers, data };
}

export const address = (method, query, options) => send(addressRoute, method, `/address${query}`, options);
export const notifications = (method, query, options) => send(notificationsRoute, method, `/notifications${query}`, options);
export const adminOrders = (query, options) => send(adminOrdersRoute, "GET", `/admin/orders${query}`, options);
// The id goes in as Next.js gives it, already decoded
export const adminOrderDetails = (orderId, { query = "", ...options } = {}) =>
    send(adminOrderDetailsRoute, "GET", `/admin/orders/${encodeURIComponent(orderId)}${query}`, { ...options, params: { orderId } });
export const orderAction = (action, orderId, options) =>
    send(orderActionRoutes[action], "POST", `/admin/orders/${encodeURIComponent(orderId)}/${action}`, { ...options, params: { orderId } });
export const driverOptions = (orderId, query = "", options) =>
    send(driverOptionsRoute, "GET", `/admin/orders/${encodeURIComponent(orderId)}/driver-options${query}`, { ...options, params: { orderId } });
export const deliveryOptions = (options) => send(deliveryOptionsRoute, "GET", "/admin/delivery-options", options);
export const placeOrder = (options) => send(ordersRoute, "POST", "/orders", options);
export const adminCategories = (method, query, options) => send(adminCategoriesRoute, method, `/admin/categories${query}`, options);
export const categoryStatus = (categoryId, options) =>
    send(categoryStatusRoute, "PATCH", `/admin/categories/${encodeURIComponent(categoryId)}/status`, { ...options, params: { categoryId } });
export const adminProducts = (method, query, options) => send(adminProductsRoute, method, `/admin/products${query}`, options);
export const adminProduct = (method, productId, options) =>
    send(adminProductRoute, method, `/admin/products/${encodeURIComponent(productId)}`, { ...options, params: { productId } });
export const productAction = (action, productId, options) =>
    send(productActionRoutes[action], "POST", `/admin/products/${encodeURIComponent(productId)}/${action}`, { ...options, params: { productId } });
export const publishNewProduct = (options) => send(newPublishedProductRoute, "POST", "/admin/products/publish", options);
export const productExtras = (options) => send(productExtrasRoute, "GET", "/admin/products/extras", options);
export const productImages = (options) => send(productImagesRoute, "POST", "/admin/products/images", options);
export const adminReport = (query, options) => send(adminReportsRoute, "GET", `/admin/reports${query}`, options);
// The file is text, not JSON
export async function exportReport(query, { headers = {} } = {}) {
    const request = new NextRequest(`http://localhost:3000/api/admin/reports/export${query}`, { headers });
    const response = await requestHeaders.run(request.headers, () => reportExportRoute.GET(request));
    // text() would hide the mark at the start of the file
    const text = Buffer.from(await response.arrayBuffer()).toString("utf8");
    return { status: response.status, headers: response.headers, text };
}
export const authApi = (method, path, options) => send(authRoute, method, `/auth${path}`, options);
export const run = (headers, action) => requestHeaders.run(new Headers(headers), action);

export const readSession = ({ headers, data }) => ({
    id: data.user.id,
    email: data.user.email,
    rawToken: data.token,
    // A web page sends its origin with the cookie, a mobile app sends only the token
    cookie: { cookie: headers.getSetCookie()[0].split(";")[0], origin: "http://localhost:3000" },
    bearer: { authorization: `Bearer ${headers.get("set-auth-token")}` },
});

export async function signUp(data) {
    const email = `test${++count}@example.com`;
    const result = await authApi("POST", "/sign-up/email", { body: { email, password, name: "Test User" } });
    assert.equal(result.status, 200);
    const user = readSession(result);
    if (data) await prisma.user.update({ where: { id: user.id }, data });
    return user;
}

export const signIn = (email) => authApi("POST", "/sign-in/email", { body: { email, password } });

export async function addAddress(user) {
    const { status, data } = await address("POST", "", { headers: user.bearer, body: place });
    assert.equal(status, 201);
    return data.address.id;
}

export const addOrder = (customerId, data = {}) =>
    prisma.order.create({
        data: {
            customerId,
            customerName: "Test User",
            customerPhone: "01000000000",
            subtotal: 100,
            deliveryFee: 20,
            total: 120,
            submissionKey: `order${++count}`,
            ...data,
        },
    });

export const addNotification = (recipientId, orderId, type = "ORDER_ACCEPTED", data = {}) =>
    prisma.notification.create({
        data: {
            type,
            recipient: { connect: { id: recipientId } },
            event: { create: { orderId, action: "ACCEPTED", toStatus: "IN_PROGRESS" } },
            ...data,
        },
    });

// A square zone. Every place used by the tests is inside or outside one of these
const square = (from, to) => ({
    type: "Polygon",
    coordinates: [[[from, from], [to, from], [to, to], [from, to], [from, from]]],
});

export const addZone = (from, to, deliveryFee, isActive = true) =>
    prisma.deliveryZone.create({
        data: { nameAr: "Test", isActive, deliveryFee, boundary: square(from, to) },
    });
