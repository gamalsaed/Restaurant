// GET and PATCH /api/admin/settings, and the public GET /api/restaurant/settings
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { addZone, prisma, send, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const adminRoute = await load("app/api/admin/settings/route.ts");
const publicRoute = await load("app/api/restaurant/settings/route.ts");

const admin = await signUp({ role: "admin" });
const customer = await signUp();
const driver = await signUp({ role: "driver" });
const suspended = await signUp({ role: "admin", banned: true });
const archived = await signUp({ role: "admin", archivedAt: new Date() });

const read = (headers = admin.cookie) => send(adminRoute, "GET", "/admin/settings", { headers });
const save = (body, headers = admin.cookie) => send(adminRoute, "PATCH", "/admin/settings", { headers, body });
const readPublic = (headers) => send(publicRoute, "GET", "/restaurant/settings", { headers });
const saved = () => prisma.restaurantSettings.findUnique({ where: { id: "restaurant" } });

// Long ago, so every save after it gets a newer version
const start = "2026-01-01T00:00:00.000Z";
const seed = (data) =>
    prisma.restaurantSettings.create({ data: { id: "restaurant", nameAr: "البيضا", updatedAt: new Date(start), ...data } });
// Saves over the version that is in the database now
async function change(body) {
    const row = await saved();
    return save({ expectedVersion: row.updatedAt.toISOString(), ...body });
}

async function assertSaved(body) {
    const { status, data } = await change(body);
    assert.equal(status, 200, JSON.stringify([body, data]));
    return data.data;
}

// A refused save names the field and leaves the row exactly as it was
async function assertRefused(body, field) {
    const before = await saved();
    const { status, data, headers } = await change(body);
    const message = JSON.stringify([body, data]);
    assert.equal(status, 400, message);
    assert.equal(data.error, "Invalid data");
    if (field) assert.ok(data.fields[field], message);
    assert.equal(headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await saved(), before, message);
}

beforeEach(() => prisma.restaurantSettings.deleteMany());
after(() => stop(prisma));

test("only an active admin can read or change the settings", async () => {
    await seed();
    const before = await saved();
    for (const [name, headers, status] of [
        ["guest", {}, 401],
        ["customer", customer.cookie, 403],
        ["customer with a token", customer.bearer, 403],
        ["driver", driver.cookie, 403],
        ["suspended admin", suspended.cookie, 403],
        ["archived admin", archived.bearer, 403],
        ["bad token with a good cookie", { ...admin.cookie, authorization: "Bearer made-up" }, 401],
    ]) {
        const answers = [await save({ expectedVersion: start, isOpen: false, role: "admin" }, headers)];
        // GET takes the cookie even next to a bad token, only changes are that strict
        if (!name.startsWith("bad token")) answers.push(await read(headers));
        for (const answer of answers) {
            assert.equal(answer.status, status, name);
            assert.deepEqual(answer.data, { error: status === 401 ? "Unauthorized" : "Forbidden" });
            assert.equal(answer.headers.get("cache-control"), "private, no-store");
        }
    }
    assert.deepEqual(await saved(), before);
});

test("a cookie only changes settings from our own site, a token needs no origin", async () => {
    await seed();
    const { cookie } = admin.cookie;
    for (const headers of [{ cookie }, { cookie, origin: "https://evil.example" }]) {
        assert.equal((await save({ expectedVersion: start, isOpen: false }, headers)).status, 403);
    }
    assert.equal((await saved()).isOpen, true);

    const answer = await save({ expectedVersion: start, isOpen: false }, admin.bearer);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("cache-control"), "private, no-store");
    assert.equal((await saved()).isOpen, false);
});

test("only JSON is read, and only after sign-in", async () => {
    await seed();
    const raw = (headers, text) => send(adminRoute, "PATCH", "/admin/settings", { headers, text });
    assert.equal((await raw({ "content-type": "application/json" }, "{")).status, 401);
    assert.equal((await raw({ ...admin.cookie, "content-type": "application/json" }, "{")).status, 400);
    assert.equal((await raw({ ...admin.cookie, "content-type": "text/plain" }, "{}")).status, 415);
});

test("reading before anything is saved creates nothing", async () => {
    for (const headers of [admin.cookie, admin.bearer]) {
        const answer = await read(headers);
        assert.equal(answer.status, 200);
        assert.deepEqual(answer.data, { success: true, data: { isConfigured: false, version: null } });
        assert.equal(answer.headers.get("cache-control"), "private, no-store");
    }
    assert.equal(await prisma.restaurantSettings.count(), 0);
});

test("the first save needs the Arabic name and no version", async () => {
    for (const body of [{ isOpen: false }, { nameEn: "El Beida" }, { nameAr: "  " }]) {
        const answer = await save({ expectedVersion: null, ...body });
        assert.equal(answer.status, 400, JSON.stringify(body));
        assert.ok(answer.data.fields.nameAr);
    }
    const stale = await save({ expectedVersion: start, nameAr: "البيضا" });
    assert.equal(stale.status, 409);
    assert.equal(stale.data.code, "SETTINGS_CHANGED");
    assert.equal(await prisma.restaurantSettings.count(), 0);

    const answer = await save({ expectedVersion: null, nameAr: "البيضا" });
    assert.equal(answer.status, 200);
    const { version, ...settings } = answer.data.data;
    assert.equal(version, (await saved()).updatedAt.toISOString());
    assert.deepEqual(settings, {
        isConfigured: true,
        nameAr: "البيضا",
        nameEn: null,
        phoneNumber: null,
        contactEmail: null,
        addressAr: null,
        addressEn: null,
        currency: "EGP",
        timezone: "Africa/Cairo",
        isOpen: true,
        openingTime: null,
        closingTime: null,
        minimumOrderAmount: "0.00",
        latitude: null,
        longitude: null,
        formattedAddress: null,
        pricePerKm: null,
        minimumDeliveryFee: null,
        notifyNewOrders: true,
        notifyDeliveryOutcome: true,
        automaticHours: false,
    });
    assert.deepEqual((await read()).data.data, answer.data.data);
});

test("two first saves at once make one row", async () => {
    const answers = await Promise.all([
        save({ expectedVersion: null, nameAr: "الأول" }),
        save({ expectedVersion: null, nameAr: "التاني" }),
    ]);
    assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
    assert.equal(answers.find(({ status }) => status === 409).data.code, "SETTINGS_CHANGED");
    const winner = answers.find(({ status }) => status === 200).data.data.nameAr;
    assert.equal(await prisma.restaurantSettings.count(), 1);
    assert.equal((await saved()).nameAr, winner);
});

test("only the sent fields change", async () => {
    await seed({
        nameEn: "El Beida",
        phoneNumber: "034801234",
        isOpen: false,
        minimumOrderAmount: 50,
        pricePerKm: 5,
        latitude: 31.2,
        longitude: 29.9,
        formattedAddress: "Sidi Bishr",
        notifyDeliveryOutcome: false,
    });
    const before = (await read()).data.data;

    const changed = await assertSaved({ nameEn: "Abu Shahd" });
    assert.deepEqual(changed, { ...before, nameEn: "Abu Shahd", version: changed.version });
    assert.ok(changed.version > before.version);
});

test("null and empty text clear a field", async () => {
    await seed({
        nameEn: "El Beida",
        phoneNumber: "034801234",
        contactEmail: "a@example.com",
        addressAr: "عنوان",
        addressEn: "Address",
        openingTime: "09:00",
        closingTime: "23:00",
        pricePerKm: 5,
        minimumDeliveryFee: 30,
    });
    const changed = await assertSaved({
        nameEn: "",
        phoneNumber: null,
        contactEmail: "  ",
        addressAr: null,
        addressEn: "",
        openingTime: null,
        closingTime: null,
        pricePerKm: null,
        minimumDeliveryFee: null,
    });
    for (const name of ["nameEn", "phoneNumber", "contactEmail", "addressAr", "addressEn", "openingTime", "closingTime", "pricePerKm", "minimumDeliveryFee"]) {
        assert.equal(changed[name], null, name);
    }
});

test("false and zero are saved as they are", async () => {
    await seed({ minimumOrderAmount: 50, pricePerKm: 5, minimumDeliveryFee: 30 });
    const changed = await assertSaved({
        isOpen: false,
        notifyNewOrders: false,
        notifyDeliveryOutcome: false,
        minimumOrderAmount: "0",
        pricePerKm: "0",
        minimumDeliveryFee: "0.00",
        latitude: 0,
        longitude: 0,
    });
    assert.deepEqual(
        [changed.isOpen, changed.notifyNewOrders, changed.notifyDeliveryOutcome, changed.minimumOrderAmount, changed.pricePerKm, changed.minimumDeliveryFee, changed.latitude, changed.longitude],
        [false, false, false, "0.00", "0.00", "0.00", 0, 0],
    );
});

test("Arabic digits, phone punctuation and email case are cleaned up", async () => {
    await seed();
    const changed = await assertSaved({
        nameAr: "  البيضا أبو شهد  ",
        phoneNumber: "(٠٣) ٤٨٠-١٢٣٤",
        contactEmail: "  Owner@Example.COM ",
        openingTime: "١٠:٣٠",
        closingTime: "٠١:٠٠",
        minimumOrderAmount: "٥٠٫٥",
        pricePerKm: "٥",
        minimumDeliveryFee: "9999999999.99",
    });
    assert.equal(changed.nameAr, "البيضا أبو شهد");
    assert.equal(changed.phoneNumber, "034801234");
    assert.equal(changed.contactEmail, "owner@example.com");
    assert.deepEqual([changed.openingTime, changed.closingTime], ["10:30", "01:00"]);
    assert.deepEqual(
        [changed.minimumOrderAmount, changed.pricePerKm, changed.minimumDeliveryFee],
        ["50.50", "5.00", "9999999999.99"],
    );
});

test("bad names, contacts and text are refused", async () => {
    await seed();
    for (const nameAr of ["", "   ", null, "x".repeat(101)]) await assertRefused({ nameAr }, "nameAr");
    await assertRefused({ nameEn: "two\nlines" }, "nameEn");
    await assertRefused({ addressAr: "x".repeat(501) }, "addressAr");
    for (const phoneNumber of ["1234", "call us", "0100000000000000"]) await assertRefused({ phoneNumber }, "phoneNumber");
    for (const contactEmail of ["owner", "owner@", "@example.com"]) await assertRefused({ contactEmail }, "contactEmail");
    for (const isOpen of ["false", 0, null]) await assertRefused({ isOpen }, "isOpen");
});

test("money that isn't exact is refused instead of rounded", async () => {
    await seed({ minimumOrderAmount: 50 });
    for (const value of ["-1", "1.234", "1e3", "ten", "", "10000000000", 30]) {
        for (const field of ["minimumOrderAmount", "pricePerKm", "minimumDeliveryFee"]) {
            await assertRefused({ [field]: value }, field);
        }
    }
    // The minimum order can't be empty, the delivery prices can
    await assertRefused({ minimumOrderAmount: null }, "minimumOrderAmount");
});

test("a location is both coordinates, in range, with at most 6 decimals", async () => {
    await seed();
    await assertRefused({ latitude: 90.000001, longitude: 0 }, "latitude");
    await assertRefused({ latitude: 0, longitude: -180.000001 }, "longitude");
    await assertRefused({ latitude: 31.1234567, longitude: 29.9 }, "latitude");
    await assertRefused({ latitude: "31.2", longitude: "29.9" }, "latitude");
    await assertRefused({ latitude: 31.2 }, "longitude");
    await assertRefused({ longitude: 29.9 }, "longitude");
    await assertRefused({ latitude: null, longitude: 29.9 }, "longitude");
    // An address says nothing without a place
    await assertRefused({ formattedAddress: "Sidi Bishr" }, "formattedAddress");

    const changed = await assertSaved({ latitude: -90, longitude: 180, formattedAddress: "Edge" });
    assert.deepEqual([changed.latitude, changed.longitude, changed.formattedAddress], [-90, 180, "Edge"]);
});

test("taking the location away takes its map address too, not the written ones", async () => {
    await seed({ latitude: 31.2, longitude: 29.9, formattedAddress: "Map text", addressAr: "عنوان", addressEn: "Address" });
    const changed = await assertSaved({ latitude: null, longitude: null });
    assert.deepEqual(
        [changed.latitude, changed.longitude, changed.formattedAddress, changed.addressAr, changed.addressEn],
        [null, null, null, "عنوان", "Address"],
    );
});

test("hours are both or none, different, and may cross midnight", async () => {
    await seed();
    await assertRefused({ openingTime: "09:00" }, "closingTime");
    await assertRefused({ openingTime: "24:00", closingTime: "01:00" }, "openingTime");
    await assertRefused({ openingTime: "09:00", closingTime: "9:30" }, "closingTime");
    await assertRefused({ openingTime: "09:00", closingTime: "09:00" }, "closingTime");

    await assertSaved({ openingTime: "18:00", closingTime: "02:00" });
    // One of them can change alone once both are saved
    assert.equal((await assertSaved({ closingTime: "03:00" })).openingTime, "18:00");
    await assertRefused({ closingTime: "18:00" }, "closingTime");
    await assertRefused({ openingTime: null }, "closingTime");
});

test("fixed, made up and missing fields are refused", async () => {
    await seed();
    for (const extra of [
        { currency: "USD" },
        { timezone: "Asia/Dubai" },
        { id: "second" },
        { version: start },
        { updatedAt: start },
        { isConfigured: false },
        { defaultLanguage: "en" },
    ]) {
        await assertRefused({ isOpen: false, ...extra });
    }
    await assertRefused({});

    const missing = await save({ isOpen: false });
    assert.equal(missing.status, 400);
    assert.ok(missing.data.fields.expectedVersion);
});

test("an old version is refused and doesn't overwrite the newer save", async () => {
    await seed();
    await assertSaved({ nameEn: "Newer" });
    for (const expectedVersion of [start, null]) {
        const answer = await save({ expectedVersion, nameEn: "Older" });
        assert.equal(answer.status, 409);
        assert.deepEqual(answer.data, { error: "The settings were changed by someone else", code: "SETTINGS_CHANGED" });
        assert.equal(answer.headers.get("cache-control"), "private, no-store");
    }
    assert.equal((await saved()).nameEn, "Newer");
});

test("two saves of the same version: one wins and the other is told", async () => {
    await seed();
    const answers = await Promise.all([
        save({ expectedVersion: start, nameEn: "First" }),
        save({ expectedVersion: start, isOpen: false }),
    ]);
    assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
    const row = await saved();
    // Never a mix of the two
    if (answers[0].status === 200) assert.deepEqual([row.nameEn, row.isOpen], ["First", true]);
    else assert.deepEqual([row.nameEn, row.isOpen], [null, false]);
});

test("guests see an unconfigured restaurant as closed, and nothing is created", async () => {
    const answer = await readPublic();
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.data, { success: true, data: { isConfigured: false, isOpen: false } });
    assert.equal(answer.headers.get("cache-control"), "no-store");
    assert.equal(await prisma.restaurantSettings.count(), 0);
});

test("the public answer has these fields and nothing else", async () => {
    await seed({
        nameEn: "El Beida",
        isOpen: true,
        openingTime: "18:00",
        closingTime: "02:00",
        minimumOrderAmount: 75.5,
        currency: "AED",
        timezone: "Asia/Dubai",
        // Private from here on
        phoneNumber: "034801234",
        contactEmail: "owner@example.com",
        addressAr: "عنوان",
        formattedAddress: "Map text",
        latitude: 31.2,
        longitude: 29.9,
        pricePerKm: 5,
        minimumDeliveryFee: 30,
        socialLinks: { facebook: "https://example.com" },
        notifyNewOrders: false,
    });
    const expected = {
        isConfigured: true,
        nameAr: "البيضا",
        nameEn: "El Beida",
        isOpen: true,
        openingTime: "18:00",
        closingTime: "02:00",
        minimumOrderAmount: "75.50",
        currency: "AED",
        timezone: "Asia/Dubai",
    };
    for (const headers of [{}, customer.cookie, admin.bearer]) {
        const answer = await readPublic(headers);
        assert.equal(answer.status, 200);
        assert.deepEqual(answer.data, { success: true, data: expected });
        assert.equal(answer.headers.get("cache-control"), "no-store");
    }
});

test("the public answer follows the admin's save right away", async () => {
    await seed({ timezone: "Nowhere/Town" });
    assert.equal((await readPublic()).data.data.isOpen, true);
    await assertSaved({ isOpen: false });

    const { data } = (await readPublic()).data;
    assert.equal(data.isOpen, false);
    // A timezone that isn't real falls back to Cairo
    assert.equal(data.timezone, "Africa/Cairo");
    assert.deepEqual([data.openingTime, data.closingTime, data.nameEn], [null, null, null]);
});
test("area changes require settings access, preserve boundaries and reject stale versions", async () => {
    const zones = await load("app/api/admin/settings/zones/route.ts");
    const zone = await addZone(20, 30, 9);
    const patch = (headers, body) => send(zones, "PATCH", "/admin/settings/zones", { headers, body });
    const body = { id: zone.id, nameAr: "منطقة", nameEn: "", deliveryFee: "11.50", isActive: false,
        expectedVersion: zone.updatedAt.toISOString() };
    assert.equal((await patch({}, body)).status, 401);
    for (const account of [customer, driver, suspended, archived]) {
        assert.equal((await patch(account.bearer, body)).status, 403);
    }
    assert.equal((await patch(admin.cookie, { ...body, deliveryFee: "-1" })).status, 400);
    assert.equal((await patch(admin.cookie, body)).status, 200);
    assert.equal((await patch(admin.bearer, body)).status, 409);
    const current = await prisma.deliveryZone.findUniqueOrThrow({ where: { id: zone.id } });
    assert.equal(current.deliveryFee.toFixed(2), "11.50");
    assert.deepEqual(current.boundary, zone.boundary);
    assert.equal(current.isActive, false);
});

test("automatic hours require a complete schedule and the manual switch can close it", async () => {
    await seed({});
    await assertRefused({ automaticHours: true }, "openingTime");
    const changed = await assertSaved({ automaticHours: true, openingTime: "21:00", closingTime: "02:00", isOpen: false });
    assert.equal(changed.automaticHours, true);
    assert.equal((await readPublic()).data.data.isOpen, false);
    await assertRefused({ openingTime: null, closingTime: null }, "openingTime");
});

test("an active area cannot be moved over another active area", async () => {
    const zones = await load("app/api/admin/settings/zones/route.ts");
    const existing = await addZone(40, 42, 9);
    const zone = await addZone(43, 45, 10);
    const patch = boundary => send(zones, "PATCH", "/admin/settings/zones", { headers: admin.cookie,
        body: { id: zone.id, expectedVersion: zone.updatedAt.toISOString(), nameAr: "Area",
            nameEn: "", deliveryFee: "10", isActive: true, boundary } });
    assert.equal((await patch(existing.boundary)).status, 409);
    assert.equal((await patch({ type: "Polygon", coordinates: [[[44,44],[45,44],[45,45],[44,44]]] })).status, 200);
});
