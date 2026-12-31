// Placing orders with a delivery price by distance. Real services and database, only the routing
// provider is faked
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { address, addZone, adminOrderDetails, place, placeOrder, prisma, send, signUp } from "./helpers.mjs";
import { addProduct, seedMenu } from "./fixtures.mjs";
import { load, stop } from "./setup.mjs";

const quoteRoute = await load("app/api/checkout/delivery-quote/route.ts");
const { getCustomerOrderDetails } = await load("shared/_services/customer-order.service.ts");
const { getCustomerOrderByNumber } = await load("app/[locale]/(customer)/account/orders/_services/order.service.ts");

const realFetch = globalThis.fetch;
const hadKey = Object.hasOwn(process.env, "OPENROUTESERVICE_API_KEY");
const savedKey = process.env.OPENROUTESERVICE_API_KEY;
const phoneNumber = "01012345678";
// 5 a kilometer, and never below 30
const pricing = { latitude: 4, longitude: 4, pricePerKm: 5, minimumDeliveryFee: 30 };

let menu, zone, admin, customer, addressId, routed, distance, answer, places = 0;

before(async () => {
    menu = await seedMenu();
    zone = await addZone(0, 10, 20);
    admin = await signUp({ role: "admin" });
});
beforeEach(async () => {
    process.env.OPENROUTESERVICE_API_KEY = "fake-routing-key";
    routed = [];
    distance = 12500;
    answer = () => Response.json({ routes: [{ summary: { distance } }] });
    globalThis.fetch = async (url, request) => {
        routed.push(JSON.parse(request.body).coordinates);
        return answer();
    };
    await setRestaurant();
    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { isActive: true, deliveryFee: 20 } });
    // Orders can't be deleted and the limit is per customer, so every test has its own
    customer = await signUp({ phoneNumber, name: "Nour Ahmed" });
    addressId = await newAddress();
});
after(() => {
    globalThis.fetch = realFetch;
    if (hadKey) process.env.OPENROUTESERVICE_API_KEY = savedKey;
    else delete process.env.OPENROUTESERVICE_API_KEY;
    return stop(prisma);
});

function setRestaurant(data) {
    const row = { nameAr: "البيضا", isOpen: true, minimumOrderAmount: 0, notifyNewOrders: true, ...pricing, ...data };
    return prisma.restaurantSettings.upsert({ where: { id: "restaurant" }, create: row, update: row });
}
const zonePricing = { pricePerKm: null, minimumDeliveryFee: null };

// A new place every time, so no distance is remembered from another test
const nextLatitude = () => Number((5 + ++places / 10_000).toFixed(4));
async function newAddress() {
    const body = { ...place, latitude: nextLatitude() };
    const { status, data } = await address("POST", "", { headers: customer.bearer, body });
    assert.equal(status, 201);
    return data.address.id;
}
// The same address row, changed the way the customer's edit would
const edit = (data, id = addressId) => prisma.address.update({ where: { id }, data });

const cartItem = (changes) => ({
    productSlug: "hawawshi", variantId: menu.hawawshi.spicy, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1, ...changes,
});
const order = (changes) => ({ submissionKey: randomUUID(), addressId, buildingNumber: "12", items: [cartItem()], ...changes });
const submit = (body) => placeOrder({ headers: customer.cookie, body });

const getQuote = (id = addressId) =>
    send(quoteRoute, "POST", "/checkout/delivery-quote", { headers: customer.cookie, body: { addressId: id } });
// What checkout sends after the customer saw this address and its fee
async function reviewed(changes) {
    const body = order(changes);
    const { status, data } = await getQuote(body.addressId);
    assert.equal(status, 200, JSON.stringify(data));
    return { ...body, expectedDeliveryFee: data.data.deliveryFee, expectedAddressVersion: data.data.addressVersion };
}

const tables = ["order", "orderAddress", "orderItem", "orderItemExtra", "orderEvent", "notification", "deliveryAttempt"];
const snapshot = async () =>
    JSON.stringify(await Promise.all(tables.map(async (table) => (await prisma[table].findMany()).map((row) => JSON.stringify(row)).sort())));
const myOrders = () =>
    prisma.order.findMany({ where: { customerId: customer.id }, include: { deliveryAddress: true, items: true } });

async function assertRefused(body, status, data) {
    const old = await snapshot();
    const result = await submit(body);
    assert.deepEqual([result.status, result.data], [status, data]);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.equal(await snapshot(), old);
}
async function assertPlaced(body) {
    const result = await submit(body);
    assert.equal(result.status, 201, JSON.stringify(result.data));
    return result.data.data;
}

const addressChanged = [409, { error: "The delivery address has changed", code: "DELIVERY_ADDRESS_CHANGED" }];
const feeChanged = [409, { error: "The delivery fee has changed", code: "DELIVERY_FEE_CHANGED" }];

test("an order by distance saves the food, the fee and the total as they were", async () => {
    const body = await reviewed({
        items: [
            cartItem({ extraSlugs: ["extra-tahini"], quantity: 2 }),
            // 10% off 140
            cartItem({ productSlug: "burger", variantId: menu.burger.double }),
        ],
    });
    const placed = await assertPlaced(body);
    assert.deepEqual([placed.subtotal, placed.deliveryFee, placed.total], ["256.00", "63.00", "319.00"]);

    // What the confirmation, tracking, history and admin pages read
    const [{ id, number }] = await myOrders();
    const details = await getCustomerOrderDetails(customer.id, id);
    const history = await getCustomerOrderByNumber(customer.id, String(number));
    const forAdmin = (await adminOrderDetails(id, { headers: admin.cookie })).data.data;
    assert.deepEqual([details.deliveryFee, details.total], ["63.00", "319.00"]);
    assert.deepEqual([history.deliveryFee, history.total], [63, 319]);
    assert.deepEqual([forAdmin.deliveryFee, forAdmin.total], ["63.00", "319.00"]);

    const read = async () => {
        const [saved] = await myOrders();
        return JSON.stringify([saved.subtotal, saved.deliveryFee, saved.total, saved.deliveryAddress, saved.items]);
    };
    const old = await read();
    await setRestaurant({ latitude: 6, pricePerKm: 50, minimumDeliveryFee: 500 });
    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { deliveryFee: 99 } });
    await edit({ latitude: 6, formattedAddress: "Moved" });
    assert.equal(await read(), old);
    assert.equal((await myOrders()).length, 1);
});

test("the delivery fee never helps to reach the minimum order", async () => {
    const body = await reviewed();
    await setRestaurant({ minimumOrderAmount: 100 });
    routed = [];
    await assertRefused(body, 422, { error: "The order is below the minimum amount", code: "MINIMUM_ORDER_NOT_REACHED", minimumOrderAmount: "100.00" });
    // Refused before a route is asked for
    assert.equal(routed.length, 0);
});

test("closing before the order is sent refuses it", async () => {
    const body = await reviewed();
    await setRestaurant({ isOpen: false });
    await assertRefused(body, 422, { error: "The restaurant is closed now", code: "RESTAURANT_CLOSED" });
});

test("a distance order needs the fee and the address version the customer saw", async () => {
    const body = await reviewed();
    const { expectedDeliveryFee, expectedAddressVersion, ...plain } = body;

    await assertRefused({ ...plain, expectedAddressVersion }, ...feeChanged);
    await assertRefused({ ...plain, expectedDeliveryFee }, ...addressChanged);
    await assertRefused(plain, ...addressChanged);
    for (const changes of [
        { expectedDeliveryFee: "free" },
        { expectedDeliveryFee: "-1.00" },
        { expectedDeliveryFee: "62.500" },
        { expectedDeliveryFee: 62.5 },
        { expectedAddressVersion: "yesterday" },
        { deliveryFee: "0.00" },
        { distanceMeters: 1 },
    ]) {
        await assertRefused({ ...body, ...changes }, 400, { error: "Invalid data" });
    }
    // A made up cheaper fee is only compared, never used
    // 62.50 is what the distance costs before it is rounded
    for (const fee of ["0.00", "62.50", "30.00"]) await assertRefused({ ...body, expectedDeliveryFee: fee }, ...feeChanged);

    // The same amount written another way is the same fee
    assert.equal((await assertPlaced({ ...body, expectedDeliveryFee: "63" })).deliveryFee, "63.00");
});

test("a price, minimum or restaurant location changed after the quote is refused", async () => {
    for (const changes of [{ pricePerKm: 6 }, { minimumDeliveryFee: 100 }, zonePricing]) {
        const body = await reviewed();
        await setRestaurant(changes);
        await assertRefused(body, ...feeChanged);
        await setRestaurant();
    }

    const body = await reviewed();
    await setRestaurant({ latitude: 4.5 });
    distance = 15000;
    await assertRefused(body, ...feeChanged);
});

test("a change that leaves the fee the same doesn't stop the order", async () => {
    distance = 1000;
    const body = await reviewed();
    await setRestaurant({ latitude: 4.5, pricePerKm: 6 });
    distance = 2000;
    assert.equal((await assertPlaced(body)).deliveryFee, "30.00");
});

test("a new price stops the order only when the rounded fee changes", async () => {
    const body = await reviewed();
    assert.equal(body.expectedDeliveryFee, "63.00");

    // 5.08 a kilometer is 63.50, which rounds to 64
    await setRestaurant({ pricePerKm: 5.08 });
    await assertRefused(body, ...feeChanged);
    // 5.03 is 62.875, still 63
    await setRestaurant({ pricePerKm: 5.03 });
    assert.equal((await assertPlaced(body)).deliveryFee, "63.00");

    const [saved] = await myOrders();
    assert.deepEqual([saved.deliveryFee.toFixed(2), saved.total.toFixed(2)], ["63.00", "123.00"]);
});

test("an order saved with piasters is replayed and read as it was saved", async () => {
    const body = await reviewed();
    const first = await assertPlaced(body);
    // As an order from before whole pound fees was saved
    await prisma.order.update({ where: { id: first.id }, data: { deliveryFee: "62.50", total: "122.50" } });
    const old = await snapshot();
    routed = [];

    const replay = await submit(body);
    assert.equal(replay.status, 200);
    assert.deepEqual([replay.data.data.deliveryFee, replay.data.data.total], ["62.50", "122.50"]);
    assert.equal(routed.length, 0);
    assert.equal(await snapshot(), old);
});

test("a price changed while the route is being asked for is refused", async () => {
    // Not quoted first, so the order has to ask the provider itself
    const { updatedAt } = await prisma.address.findUnique({ where: { id: addressId } });
    const body = order({ expectedDeliveryFee: "63.00", expectedAddressVersion: updatedAt.toISOString() });
    answer = async () => {
        await setRestaurant({ pricePerKm: 9 });
        return Response.json({ routes: [{ summary: { distance } }] });
    };
    await assertRefused(body, ...feeChanged);
});

// ---------- The address the customer reviewed ----------

test("an address moved after review is refused although the fee is the same", async () => {
    distance = 1000;
    const original = await reviewed();
    assert.equal(original.expectedDeliveryFee, "30.00");

    await edit({ latitude: nextLatitude() });
    distance = 4500;
    routed = [];
    await assertRefused(original, ...addressChanged);
    assert.equal(routed.length, 0);

    // The customer looks again and confirms. Same fee, one order, at the new place
    const again = await reviewed({ submissionKey: original.submissionKey });
    assert.equal(again.expectedDeliveryFee, "30.00");
    assert.notEqual(again.expectedAddressVersion, original.expectedAddressVersion);
    await assertPlaced(again);

    const saved = await myOrders();
    const { latitude } = await prisma.address.findUnique({ where: { id: addressId } });
    assert.equal(saved.length, 1);
    assert.equal(saved[0].deliveryAddress.latitude.toString(), latitude.toString());
});

test("an address moved after review is refused although both distances round to the same pounds", async () => {
    const original = await reviewed();
    assert.equal(original.expectedDeliveryFee, "63.00");
    await edit({ latitude: nextLatitude() });
    // 62.75 pounds
    distance = 12550;
    await assertRefused(original, ...addressChanged);

    const again = await reviewed({ submissionKey: original.submissionKey });
    assert.equal(again.expectedDeliveryFee, "63.00");
    await assertPlaced(again);
    assert.equal((await myOrders()).length, 1);
});

test("any edit of the address needs a new review", async () => {
    for (const changes of [
        { formattedAddress: "Another building" },
        { latitude: nextLatitude() },
        { buildingNumber: "99" },
    ]) {
        const body = await reviewed();
        await edit(changes);
        await assertRefused(body, ...addressChanged);
    }

    const body = await reviewed();
    await edit({ latitude: nextLatitude() });
    distance = 20000;
    await assertRefused(body, ...addressChanged);
});

test("moved out of the areas: first a review, then refused as outside", async () => {
    const body = await reviewed();
    const { updatedAt } = await edit({ latitude: 50, longitude: 50 });
    await assertRefused(body, ...addressChanged);
    await assertRefused({ ...body, expectedAddressVersion: updatedAt.toISOString() }, 422, {
        error: "This location is outside our delivery area", code: "outside",
    });
});

for (const [when, duringRoute] of [
    ["while the route is asked for", async (change) => {
        await change();
        return Response.json({ routes: [{ summary: { distance: 12500 } }] });
    }],
    // After the provider answered, before the order's transaction
    ["between the quote and the save", async (change) => ({
        ok: true,
        json: async () => {
            await change();
            return { routes: [{ summary: { distance: 12500 } }] };
        },
    })],
]) {
    test(`an address edited or deleted ${when} is not ordered to`, async () => {
        for (const [change, refusal] of [
            [(id) => edit({ formattedAddress: "Changed meanwhile" }, id), addressChanged],
            [(id) => prisma.address.delete({ where: { id } }), [404, { error: "Address not found", code: "not-found" }]],
        ]) {
            const id = await newAddress();
            const { updatedAt } = await prisma.address.findUnique({ where: { id } });
            const body = order({ addressId: id, expectedDeliveryFee: "63.00", expectedAddressVersion: updatedAt.toISOString() });
            answer = () => duringRoute(() => change(id));
            await assertRefused(body, ...refusal);
        }
        assert.equal(routed.length, 2);
    });
}

test("by zone, the address version is checked when sent and not required", async () => {
    await setRestaurant(zonePricing);
    const body = await reviewed();
    assert.equal(body.expectedDeliveryFee, "20.00");
    await edit({ formattedAddress: "Another building" });
    await assertRefused(body, ...addressChanged);

    const plain = order();
    await assertRefused({ ...plain, expectedDeliveryFee: "19.00" }, ...feeChanged);
    // As apps from before distance pricing send it
    assert.equal((await assertPlaced(plain)).deliveryFee, "20.00");
    const second = await reviewed();
    assert.deepEqual([(await assertPlaced(second)).total, routed.length], ["80.00", 0]);
});

// ---------- Routing problems ----------

test("an order is not saved while the fee can't be worked out", async (t) => {
    t.mock.method(console, "error", () => {});
    const { updatedAt } = await prisma.address.findUnique({ where: { id: addressId } });
    const body = order({ expectedDeliveryFee: "63.00", expectedAddressVersion: updatedAt.toISOString() });
    const temporary = "The delivery fee can't be calculated right now";

    answer = () => Response.json({ error: "down" }, { status: 503 });
    await assertRefused(body, 503, { error: temporary, code: "ROUTING_UNAVAILABLE" });
    delete process.env.OPENROUTESERVICE_API_KEY;
    await assertRefused(body, 500, { error: "Delivery pricing is not set up", code: "DELIVERY_PRICING_UNAVAILABLE" });

    // The same key works once the provider is back
    process.env.OPENROUTESERVICE_API_KEY = "fake-routing-key";
    answer = () => Response.json({ routes: [{ summary: { distance } }] });
    await assertPlaced(body);
});

// ---------- Sending an order again ----------

test("a saved order is found again whatever changed since, without asking for a route", async (t) => {
    t.mock.method(console, "error", () => {});
    const gone = await addProduct(menu.categories.sides, { slug: "gone-soon", nameAr: "مؤقت", basePrice: 30 });
    const body = await reviewed({ items: [cartItem(), cartItem({ productSlug: "gone-soon", variantId: null })] });
    const first = await assertPlaced(body);
    const old = await snapshot();

    async function assertReplayed(when) {
        routed = [];
        const result = await submit(body);
        assert.deepEqual([result.status, result.data.data], [200, { ...first, replayed: true }], when);
        assert.equal(routed.length, 0, when);
        // The deleted product unlinks its order item, nothing else may move
        if (when !== "deleted product") assert.equal(await snapshot(), old, when);
    }

    await setRestaurant({ isOpen: false, minimumOrderAmount: 5000 });
    await assertReplayed("closed, with a higher minimum");
    await setRestaurant({ latitude: 6, pricePerKm: 50, minimumDeliveryFee: 500 });
    await assertReplayed("new restaurant location and prices");
    await prisma.restaurantSettings.delete({ where: { id: "restaurant" } });
    await assertReplayed("no settings");
    await setRestaurant();

    await edit({ latitude: nextLatitude(), formattedAddress: "Moved" });
    await assertReplayed("moved address");
    await prisma.address.delete({ where: { id: addressId } });
    await assertReplayed("deleted address");

    delete process.env.OPENROUTESERVICE_API_KEY;
    await assertReplayed("no routing key");
    process.env.OPENROUTESERVICE_API_KEY = "fake-routing-key";
    answer = () => Response.json({}, { status: 503 });
    await assertReplayed("provider down");

    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { isActive: false } });
    await assertReplayed("zone switched off");

    const setSpicy = (data) => prisma.productVariant.update({ where: { id: menu.hawawshi.spicy }, data });
    await setSpicy({ isAvailable: false });
    try {
        await assertReplayed("unavailable choice");
    } finally {
        await setSpicy({ isAvailable: true });
    }
    await prisma.product.delete({ where: { id: gone.id } });
    await assertReplayed("deleted product");
    assert.equal((await myOrders()).length, 1);
});

test("the routing limit stops new addresses, not a saved order", async () => {
    const body = await reviewed();
    const first = await assertPlaced(body);
    for (let index = 0; index < 9; index++) assert.equal((await getQuote(await newAddress())).status, 200);

    const next = await newAddress();
    const { updatedAt } = await prisma.address.findUnique({ where: { id: next } });
    routed = [];
    const refused = await submit(order({ addressId: next, expectedDeliveryFee: "63.00", expectedAddressVersion: updatedAt.toISOString() }));
    assert.deepEqual([refused.status, refused.data.code], [429, "ROUTING_RATE_LIMITED"]);
    assert.ok(Number(refused.headers.get("retry-after")) > 0);

    const replay = await submit(body);
    assert.deepEqual([replay.status, replay.data.data.id], [200, first.id]);
    assert.equal(routed.length, 0);
    assert.equal((await myOrders()).length, 1);
});
