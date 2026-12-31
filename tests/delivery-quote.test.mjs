// POST /api/checkout/delivery-quote. The routing provider is faked, so no quota is used
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { address, addZone, place, prisma, send, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const route = await load("app/api/checkout/delivery-quote/route.ts");

const realFetch = globalThis.fetch;
const hadKey = Object.hasOwn(process.env, "OPENROUTESERVICE_API_KEY");
const savedKey = process.env.OPENROUTESERVICE_API_KEY;
const fakeKey = "fake-routing-key";

const zone = await addZone(0, 10, 20);
const admin = await signUp({ role: "admin" });
const driver = await signUp({ role: "driver" });
const pricing = { latitude: 4, longitude: 4, pricePerKm: 5, minimumDeliveryFee: 30 };

let customer, requests, answer, addresses = 0;
const routes = (distance) => () => Response.json({ routes: [{ summary: { distance } }] });

beforeEach(async () => {
    process.env.OPENROUTESERVICE_API_KEY = fakeKey;
    requests = [];
    answer = routes(12500);
    globalThis.fetch = async (url, request) => {
        requests.push({ url: String(url), body: JSON.parse(request.body) });
        return answer();
    };
    await setRestaurant();
    await prisma.deliveryZone.deleteMany({ where: { id: { not: zone.id } } });
    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { isActive: true, deliveryFee: 20 } });
    // The limit is per customer, so every test has its own
    customer = await signUp();
});
after(() => {
    globalThis.fetch = realFetch;
    if (hadKey) process.env.OPENROUTESERVICE_API_KEY = savedKey;
    else delete process.env.OPENROUTESERVICE_API_KEY;
    return stop(prisma);
});

function setRestaurant(data) {
    const row = { nameAr: "البيضا", isOpen: true, ...pricing, ...data };
    return prisma.restaurantSettings.upsert({ where: { id: "restaurant" }, create: row, update: row });
}

// A new place every time, so no distance is remembered from another test
async function newAddress(user = customer) {
    addresses += 1;
    const body = { ...place, latitude: Number((5 + addresses / 10_000).toFixed(4)) };
    const answer = await address("POST", "", { headers: user.bearer, body });
    assert.equal(answer.status, 201);
    return answer.data.address.id;
}

const quote = (addressId, { headers = customer.cookie, body = { addressId } } = {}) =>
    send(route, "POST", "/checkout/delivery-quote", { headers, body });

async function assertAnswer(request, status, data) {
    const result = await request;
    assert.deepEqual([result.status, result.data], [status, data]);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    return result;
}

test("only an active customer gets a quote", async () => {
    const id = await newAddress();
    const banned = await signUp({ banned: true });
    for (const [headers, status] of [
        [{}, 401],
        [{ authorization: "Bearer made-up" }, 401],
        [driver.cookie, 403],
        [admin.bearer, 403],
        [banned.cookie, 403],
        // The cookie without our site's origin
        [{ cookie: customer.cookie.cookie }, 403],
    ]) {
        await assertAnswer(quote(id, { headers }), status, { error: status === 401 ? "Unauthorized" : "Forbidden" });
    }
    assert.equal(requests.length, 0);
    for (const headers of [customer.cookie, customer.bearer]) assert.equal((await quote(id, { headers })).status, 200);
});

test("another customer's, a missing and a deleted address look the same", async () => {
    const other = await signUp();
    const theirs = await newAddress(other);
    const deleted = await newAddress();
    await prisma.address.delete({ where: { id: deleted } });

    for (const id of [theirs, deleted, "missing"]) {
        await assertAnswer(quote(id), 404, { error: "Address not found", code: "not-found" });
    }
    assert.equal(requests.length, 0);
});

test("only the address id is taken from the request", async () => {
    const addressId = await newAddress();
    for (const extra of [
        { customerId: "someone" },
        { deliveryFee: "0.00" },
        { distanceMeters: 1 },
        { latitude: 1, longitude: 1 },
        { pricePerKm: "0" },
    ]) {
        await assertAnswer(quote(addressId, { body: { addressId, ...extra } }), 400, { error: "Invalid data" });
    }
    await assertAnswer(quote(addressId, { body: {} }), 400, { error: "Invalid data" });
    assert.equal(requests.length, 0);
});

test("no quote and no routing request while the restaurant takes no orders", async () => {
    const id = await newAddress();
    await setRestaurant({ isOpen: false });
    await assertAnswer(quote(id), 422, { error: "The restaurant is closed now", code: "RESTAURANT_CLOSED" });
    await prisma.restaurantSettings.delete({ where: { id: "restaurant" } });
    await assertAnswer(quote(id), 422, { error: "The restaurant is not set up to take orders yet", code: "RESTAURANT_NOT_CONFIGURED" });
    assert.equal(requests.length, 0);
});

test("an address outside the areas, in two of them or with none set up is refused first", async () => {
    const id = await newAddress();
    const code = async () => {
        const { status, data } = await quote(id);
        assert.equal(status, 422);
        return data.code;
    };

    await addZone(0, 10, 30);
    assert.equal(await code(), "ambiguous");
    await prisma.deliveryZone.updateMany({ data: { isActive: false } });
    assert.equal(await code(), "unconfigured");
    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { isActive: true } });
    await prisma.address.update({ where: { id }, data: { latitude: 50, longitude: 50 } });
    assert.equal(await code(), "outside");
    assert.equal(requests.length, 0);
});

test("without both prices and the location, the zone gives the fee", async () => {
    const id = await newAddress();
    const { updatedAt } = await prisma.address.findUnique({ where: { id } });
    for (const missing of [
        { pricePerKm: null, minimumDeliveryFee: null },
        { pricePerKm: null },
        { minimumDeliveryFee: null },
        { latitude: null, longitude: null },
    ]) {
        await setRestaurant(missing);
        await assertAnswer(quote(id), 200, {
            success: true,
            data: { addressId: id, addressVersion: updatedAt.toISOString(), pricingSource: "ZONE", distanceMeters: null, deliveryFee: "20.00" },
        });
    }
    assert.equal(requests.length, 0);
});

test("a zone's own fee is not rounded to whole pounds", async () => {
    await setRestaurant({ pricePerKm: null, minimumDeliveryFee: null });
    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { deliveryFee: "20.75" } });
    const { status, data } = await quote(await newAddress());
    assert.equal(status, 200);
    assert.deepEqual([data.data.pricingSource, data.data.deliveryFee], ["ZONE", "20.75"]);
    assert.equal(requests.length, 0);
});

test("a distance price has the exact distance, the fee as money and the address version", async () => {
    const id = await newAddress();
    const saved = await prisma.address.findUnique({ where: { id } });
    const data = (distanceMeters, deliveryFee) => ({
        success: true,
        data: { addressId: id, addressVersion: saved.updatedAt.toISOString(), pricingSource: "DISTANCE", distanceMeters, deliveryFee },
    });

    // Nothing about the restaurant's location or prices comes along
    await assertAnswer(quote(id), 200, data(12500, "63.00"));
    assert.deepEqual(requests[0].body.coordinates, [[4, 4], [5, saved.latitude.toNumber()]]);

    // The provider is asked once, the price is worked out each time
    await setRestaurant({ pricePerKm: 7 });
    await assertAnswer(quote(id), 200, data(12500, "88.00"));
    await setRestaurant({ minimumDeliveryFee: 100 });
    await assertAnswer(quote(id), 200, data(12500, "100.00"));
    assert.equal(requests.length, 1);

    // A restaurant that moved means a new route
    await setRestaurant({ latitude: 4.5 });
    answer = routes(6000.9);
    await assertAnswer(quote(id), 200, data(6000.9, "30.00"));
    assert.equal(requests.length, 2);
});

test("a failed route never falls back to the zone's fee", async (t) => {
    const log = t.mock.method(console, "error", () => {});
    const temporary = "The delivery fee can't be calculated right now";
    for (const [response, status, data] of [
        [() => Response.json({ routes: [] }), 422, { error: "No road route to this address", code: "NO_ROUTE" }],
        [() => Response.json({ error: "private" }, { status: 429 }), 429, { error: temporary, code: "ROUTING_RATE_LIMITED" }],
        [() => Response.json({ error: "private" }, { status: 503 }), 503, { error: temporary, code: "ROUTING_UNAVAILABLE" }],
        [() => Response.json({}), 503, { error: temporary, code: "ROUTING_UNAVAILABLE" }],
        [() => Response.json({ error: `private ${fakeKey}` }, { status: 401 }), 500, { error: "Delivery pricing is not set up", code: "DELIVERY_PRICING_UNAVAILABLE" }],
    ]) {
        answer = response;
        const result = await assertAnswer(quote(await newAddress()), status, data);
        if (status === 429) assert.equal(result.headers.get("retry-after"), "60");
    }

    delete process.env.OPENROUTESERVICE_API_KEY;
    await assertAnswer(quote(await newAddress()), 500, { error: "Delivery pricing is not set up", code: "DELIVERY_PRICING_UNAVAILABLE" });

    // Only our own codes are logged
    assert.deepEqual(log.mock.calls.map((call) => call.arguments), [
        ["Delivery pricing failed", "ROUTING_ACCESS_DENIED"],
        ["Delivery pricing failed", "ROUTING_NOT_CONFIGURED"],
    ]);
});

test("ten new routes in ten minutes for each customer", async () => {
    const ids = [];
    for (let index = 0; index < 11; index++) ids.push(await newAddress());

    // None of these cost a routing request, so none counts
    await setRestaurant({ isOpen: false });
    for (const id of ids) assert.equal((await quote(id)).status, 422);
    await setRestaurant();
    for (let index = 0; index < 12; index++) assert.equal((await quote("missing")).status, 404);
    for (let index = 0; index < 15; index++) assert.equal((await quote(ids[0])).status, 200);
    assert.equal(requests.length, 1);

    for (const id of ids.slice(1, 10)) assert.equal((await quote(id)).status, 200);
    const refused = await assertAnswer(quote(ids[10]), 429, {
        error: "The delivery fee can't be calculated right now", code: "ROUTING_RATE_LIMITED",
    });
    const retryAfter = Number(refused.headers.get("retry-after"));
    assert.ok(Number.isInteger(retryAfter) && retryAfter > 0 && retryAfter <= 600, String(retryAfter));
    assert.equal(requests.length, 10);

    // A remembered route still answers, and another customer is not affected
    assert.equal((await quote(ids[3])).status, 200);
    const other = await signUp();
    assert.equal((await quote(await newAddress(other), { headers: other.cookie })).status, 200);
    assert.equal(requests.length, 11);
});
