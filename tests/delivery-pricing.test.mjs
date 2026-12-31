// The fee formula and the routing provider. Every network call is faked, so no quota is used
import assert from "node:assert/strict";
import { after, afterEach, beforeEach, mock, test } from "node:test";
import { load, stop } from "./setup.mjs";

const { Prisma } = await load("../generated/prisma/client.ts");
const { calculateDeliveryFee, getDistancePricing, isQuoteCurrent } = await load(
    "features/delivery-pricing/_utils/delivery-pricing.utils.ts",
);
const { getDrivingDistance } = await load("features/delivery-pricing/_services/routing.service.ts");
const { DeliveryPricingError } = await load("shared/_utils/service-error.utils.ts");

const decimal = (value) => new Prisma.Decimal(value);
const fee = (distanceMeters, pricePerKm = "5.00", minimumDeliveryFee = "30.00") =>
    calculateDeliveryFee({
        distanceMeters,
        pricePerKm: decimal(pricePerKm),
        minimumDeliveryFee: decimal(minimumDeliveryFee),
    }).toFixed(2);
const pricingError = (code) => (error) => error instanceof DeliveryPricingError && error.code === code;
// Lets a request get as far as the faked network
const settle = () => new Promise(setImmediate);

const realFetch = globalThis.fetch;
// Put back after each test, without ever reading what was there
const hadKey = Object.hasOwn(process.env, "OPENROUTESERVICE_API_KEY");
const savedKey = process.env.OPENROUTESERVICE_API_KEY;
const fakeKey = "fake-routing-key";
let requests, answer, place = 0;

const routes = (distance) => () => Response.json({ routes: [{ summary: { distance } }] });
const failure = (status, error) => () => Response.json({ error }, { status });

// New places for every test, so a distance saved by one test is never seen by another
function trip() {
    place += 1;
    return [
        { latitude: 31.2, longitude: 29.9 },
        { latitude: 31.3, longitude: 29.9 + place / 1000 },
    ];
}

beforeEach(() => {
    process.env.OPENROUTESERVICE_API_KEY = fakeKey;
    requests = [];
    answer = routes(4200);
    globalThis.fetch = async (url, request) => {
        requests.push({ url: String(url), ...request });
        return answer(request);
    };
});
afterEach(() => {
    mock.timers.reset();
});
after(() => {
    globalThis.fetch = realFetch;
    if (hadKey) process.env.OPENROUTESERVICE_API_KEY = savedKey;
    else delete process.env.OPENROUTESERVICE_API_KEY;
    return stop({ $disconnect() {} });
});

test("the minimum is the lowest fee, and the distance price takes over above it", () => {
    for (const [meters, expected] of [
        [0, "30.00"],
        [500, "30.00"],
        [1000, "30.00"],
        [2500, "30.00"],
        [5000, "30.00"],
        [6000, "30.00"],
        [6400, "32.00"],
        [6500, "33.00"],
        [7500, "38.00"],
        [8900, "45.00"],
        [10000, "50.00"],
        [12500, "63.00"],
    ]) {
        assert.equal(fee(meters), expected, `${meters} m`);
    }
});

test("zero is a real price and a real minimum", () => {
    assert.equal(fee(8000, "0", "30.00"), "30.00");
    assert.equal(fee(500, "5.00", "0"), "3.00");
    assert.equal(fee(8000, "0", "0"), "0.00");
    assert.equal(fee(0, "5.00", "0"), "0.00");
});

test("the fee is a whole number of pounds, half up", () => {
    // At 5 a kilometer: 32.20, 32.49, 32.495, 32.50, 37.50 and 44.85
    for (const [meters, expected] of [
        [6440, "32.00"],
        [6498, "32.00"],
        [6499, "32.00"],
        [6500, "33.00"],
        [7500, "38.00"],
        [8970, "45.00"],
    ]) {
        assert.equal(fee(meters), expected, `${meters} m`);
    }
    // A price with a fraction of its own: 3.33 * 1.5 = 4.995
    assert.equal(fee(1500, "3.33", "0"), "5.00");
});

test("the distance is not rounded before it is priced", () => {
    // 6499.9 m is 32.4995 pounds. Rounded to whole meters or to 0.1 km first, it would cost 33
    assert.equal(fee(6499.9), "32.00");
    // 1449.9 m at 10 is 14.499, and 14.50 once rounded to piasters
    assert.equal(fee(1449.9, "10", "0"), "14.00");
    assert.equal(fee(1450, "10", "0"), "15.00");
});

test("a minimum with piasters is rounded up, and never added on top", () => {
    assert.equal(fee(0, "5.00", "30.01"), "31.00");
    assert.equal(fee(1000, "5.00", "30.50"), "31.00");
    // 30.40 by distance is 30, still under the minimum's 31
    assert.equal(fee(6080, "5.00", "30.20"), "31.00");
    // Above the minimum only the distance price counts
    assert.equal(fee(10_000, "5.00", "30.99"), "50.00");
});

test("a distance or price that can't be charged is refused", () => {
    for (const meters of [-1, NaN, Infinity, -Infinity]) {
        assert.throws(() => fee(meters), pricingError("INVALID_DISTANCE"), String(meters));
    }
    for (const [pricePerKm, minimum] of [
        ["-1", "30"],
        ["5", "-0.01"],
        ["NaN", "30"],
        ["Infinity", "30"],
        ["10000000000.00", "30"],
    ]) {
        assert.throws(() => fee(1000, pricePerKm, minimum), pricingError("INVALID_PRICING_CONFIGURATION"));
    }
    // The biggest whole pounds the column holds still work
    assert.equal(fee(1000, "9999999999.49", "0"), "9999999999.00");
    assert.equal(fee(1000, "5.00", "9999999999.00"), "9999999999.00");
    // Rounding, or a longer trip, can take the fee over it
    for (const [meters, pricePerKm, minimum] of [
        [1000, "9999999999.50", "0"],
        [1000, "5.00", "9999999999.01"],
        [2000, "9999999999.99", "0"],
    ]) {
        assert.throws(() => fee(meters, pricePerKm, minimum), pricingError("INVALID_DELIVERY_FEE"));
    }
});

test("distance pricing needs the location and both prices, and zero counts as set", () => {
    const settings = (changes) => ({
        latitude: decimal("31.2"),
        longitude: decimal("29.9"),
        pricePerKm: decimal("5"),
        minimumDeliveryFee: decimal("30"),
        ...changes,
    });
    assert.deepEqual(getDistancePricing(null), { status: "none" });
    assert.deepEqual(getDistancePricing(settings({ pricePerKm: null, minimumDeliveryFee: null })), {
        status: "none",
    });
    for (const missing of ["latitude", "longitude", "pricePerKm", "minimumDeliveryFee"]) {
        assert.deepEqual(getDistancePricing(settings({ [missing]: null })), { status: "partial" }, missing);
    }

    const zeros = getDistancePricing(
        settings({
            latitude: decimal(0),
            longitude: decimal(0),
            pricePerKm: decimal(0),
            minimumDeliveryFee: decimal(0),
        }),
    );
    assert.equal(zeros.status, "complete");
    assert.deepEqual(zeros.origin, { latitude: 0, longitude: 0 });
    assert.equal(zeros.pricePerKm.toFixed(2), "0.00");

    assert.throws(
        () => getDistancePricing(settings({ pricePerKm: decimal("-1") })),
        pricingError("INVALID_PRICING_CONFIGURATION"),
    );
});

test("a quote is current only while everything it came from is unchanged", () => {
    const zone = { id: "zone", nameAr: "Zone", nameEn: null, deliveryFee: 20 };
    const destination = { latitude: 31.3, longitude: 29.95 };
    const origin = { latitude: 31.2, longitude: 29.9 };
    const pricing = { status: "complete", origin, pricePerKm: decimal(5), minimumDeliveryFee: decimal(30) };
    const quote = {
        pricingSource: "DISTANCE",
        zone,
        destination,
        origin,
        pricePerKm: decimal(5),
        minimumDeliveryFee: decimal(30),
        deliveryFee: decimal(30),
    };
    const current = (changes) => isQuoteCurrent(quote, { destination, zone, pricing, ...changes });

    assert.equal(current(), true);
    assert.equal(current({ zone: { ...zone, id: "another" } }), false);
    assert.equal(current({ destination: { ...destination, latitude: 31.31 } }), false);
    assert.equal(current({ pricing: { ...pricing, origin: { ...origin, longitude: 29.91 } } }), false);
    assert.equal(current({ pricing: { ...pricing, pricePerKm: decimal(6) } }), false);
    assert.equal(current({ pricing: { ...pricing, minimumDeliveryFee: decimal(31) } }), false);
    assert.equal(current({ pricing: { status: "none" } }), false);
    // A zone's own fee doesn't matter while the distance sets the price
    assert.equal(current({ zone: { ...zone, deliveryFee: 99 } }), true);

    const zoneQuote = { pricingSource: "ZONE", zone, destination, deliveryFee: decimal(20) };
    const zoneCurrent = (changes) =>
        isQuoteCurrent(zoneQuote, { destination, zone, pricing: { status: "none" }, ...changes });
    assert.equal(zoneCurrent(), true);
    assert.equal(zoneCurrent({ zone: { ...zone, deliveryFee: 25 } }), false);
    assert.equal(zoneCurrent({ pricing }), false);
});

test("asks the routing provider for a car route, longitude first, in meters", async () => {
    const origin = { latitude: 31.2001, longitude: 29.9001 };
    const destination = { latitude: 31.2502, longitude: 29.9502 };
    answer = routes(7345.6);

    assert.equal(await getDrivingDistance(origin, destination), 7345.6);

    assert.equal(requests.length, 1);
    const [request] = requests;
    assert.equal(request.url, "https://api.heigit.org/openrouteservice/v2/directions/driving-car/json");
    assert.equal(request.method, "POST");
    assert.equal(request.headers.Authorization, fakeKey);
    const body = JSON.parse(request.body);
    assert.deepEqual(body.coordinates, [
        [29.9001, 31.2001],
        [29.9502, 31.2502],
    ]);
    assert.equal(body.units, "m");
    // The key belongs in the header only
    assert.equal(request.body.includes(fakeKey), false);
    assert.equal(request.url.includes(fakeKey), false);
});

test("the same place is zero meters away without asking anyone", async () => {
    delete process.env.OPENROUTESERVICE_API_KEY;
    let counted = 0;
    const here = { latitude: 31.4, longitude: 29.8 };
    assert.equal(await getDrivingDistance(here, { ...here }, () => counted++), 0);
    assert.equal(requests.length, 0);
    assert.equal(counted, 0);
});

test("a missing key or an impossible place never reaches the provider", async () => {
    const [origin, destination] = trip();
    for (const [from, to, code] of [
        [{ latitude: 91, longitude: 0 }, destination, "INVALID_RESTAURANT_LOCATION"],
        [{ latitude: NaN, longitude: 0 }, destination, "INVALID_RESTAURANT_LOCATION"],
        [origin, { latitude: 0, longitude: -181 }, "INVALID_CUSTOMER_LOCATION"],
        [origin, { latitude: Infinity, longitude: 0 }, "INVALID_CUSTOMER_LOCATION"],
    ]) {
        await assert.rejects(getDrivingDistance(from, to), pricingError(code));
    }
    for (const key of [undefined, "", "   "]) {
        if (key === undefined) delete process.env.OPENROUTESERVICE_API_KEY;
        else process.env.OPENROUTESERVICE_API_KEY = key;
        await assert.rejects(getDrivingDistance(origin, destination), pricingError("ROUTING_NOT_CONFIGURED"));
    }
    assert.equal(requests.length, 0);
});

test("an answer without a usable distance is refused, never read as zero", async () => {
    for (const [body, code] of [
        [{ routes: [] }, "NO_ROUTE"],
        [{ routes: [{ summary: {} }] }, "ROUTING_INVALID_RESPONSE"],
        [{ routes: [{ summary: { distance: -5 } }] }, "ROUTING_INVALID_RESPONSE"],
        [{ routes: [{ summary: { distance: "4200" } }] }, "ROUTING_INVALID_RESPONSE"],
        [{ features: [] }, "ROUTING_INVALID_RESPONSE"],
    ]) {
        answer = () => Response.json(body);
        await assert.rejects(getDrivingDistance(...trip()), pricingError(code), JSON.stringify(body));
    }

    answer = () => new Response("<html>gateway</html>", { headers: { "content-type": "application/json" } });
    await assert.rejects(getDrivingDistance(...trip()), pricingError("ROUTING_INVALID_RESPONSE"));
});

test("provider failures become our own codes, without the provider's words", async () => {
    const secret = `private provider text ${fakeKey}`;
    for (const [status, error, code] of [
        [401, secret, "ROUTING_ACCESS_DENIED"],
        [403, secret, "ROUTING_ACCESS_DENIED"],
        [403, "Daily quota exceeded", "ROUTING_RATE_LIMITED"],
        [429, secret, "ROUTING_RATE_LIMITED"],
        [500, secret, "ROUTING_UNAVAILABLE"],
        [503, secret, "ROUTING_UNAVAILABLE"],
        [404, { code: 2009, message: secret }, "NO_ROUTE"],
        [404, { code: 2010, message: secret }, "NO_ROUTE"],
        [400, { code: 2003, message: secret }, "ROUTING_REQUEST_REJECTED"],
    ]) {
        answer = failure(status, error);
        await assert.rejects(getDrivingDistance(...trip()), (problem) => {
            assert.equal(problem.code, code, `${status} ${JSON.stringify(error)}`);
            assert.equal(problem.message.includes(fakeKey), false);
            assert.equal(problem.message.includes("private provider text"), false);
            assert.equal(problem.cause, undefined);
            assert.equal("response" in problem, false);
            return true;
        });
    }

    answer = () => {
        throw new TypeError(`fetch failed ${fakeKey}`);
    };
    await assert.rejects(getDrivingDistance(...trip()), pricingError("ROUTING_UNAVAILABLE"));
});

test("a request that takes too long is cancelled after 6 seconds", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    let signal;
    answer = (request) => {
        signal = request.signal;
        return new Promise((resolve, reject) => {
            signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        });
    };
    const waiting = assert.rejects(getDrivingDistance(...trip()), pricingError("ROUTING_TIMEOUT"));
    await settle();

    mock.timers.tick(5_999);
    assert.equal(signal.aborted, false);
    mock.timers.tick(1);
    assert.equal(signal.aborted, true);
    await waiting;
});

test("the same trip is asked about once, also while the first request is still running", async () => {
    const [origin, destination] = trip();
    let counted = 0;
    let finish;
    answer = () => new Promise((resolve) => (finish = () => resolve(routes(900)())));

    const first = getDrivingDistance(origin, destination, () => counted++);
    const second = getDrivingDistance(origin, destination, () => counted++);
    await settle();
    finish();
    assert.deepEqual(await Promise.all([first, second]), [900, 900]);
    assert.equal(await getDrivingDistance(origin, destination, () => counted++), 900);

    assert.equal(requests.length, 1);
    assert.equal(counted, 1);
});

test("moving the restaurant or the customer asks for a new route", async () => {
    const [origin, destination] = trip();
    await getDrivingDistance(origin, destination);
    await getDrivingDistance({ ...origin, latitude: origin.latitude + 0.000001 }, destination);
    await getDrivingDistance(origin, { ...destination, longitude: destination.longitude + 0.000001 });
    // The way back is a different trip
    await getDrivingDistance(destination, origin);
    assert.equal(requests.length, 4);
});

test("a new price changes the fee of a remembered distance", async () => {
    const [origin, destination] = trip();
    answer = routes(10_000);
    assert.equal(fee(await getDrivingDistance(origin, destination), "5", "30"), "50.00");
    assert.equal(fee(await getDrivingDistance(origin, destination), "7", "30"), "70.00");
    assert.equal(requests.length, 1);
});

test("a failure is not remembered", async () => {
    const [origin, destination] = trip();
    answer = failure(503, "down");
    await assert.rejects(getDrivingDistance(origin, destination), pricingError("ROUTING_UNAVAILABLE"));
    answer = routes(1500);
    assert.equal(await getDrivingDistance(origin, destination), 1500);
    assert.equal(requests.length, 2);
});

test("a remembered distance is asked about again after an hour", async () => {
    mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-01-01T10:00:00Z") });
    const [origin, destination] = trip();
    await getDrivingDistance(origin, destination);
    mock.timers.tick(60 * 60 * 1000 - 1);
    await getDrivingDistance(origin, destination);
    assert.equal(requests.length, 1);
    mock.timers.tick(1);
    await getDrivingDistance(origin, destination);
    assert.equal(requests.length, 2);
});

test("a limit of our own refuses before the request goes out", async () => {
    const limit = () => {
        throw new DeliveryPricingError("ROUTING_RATE_LIMITED", 30);
    };
    await assert.rejects(getDrivingDistance(...trip(), limit), (error) => error.retryAfter === 30);
    assert.equal(requests.length, 0);
});
