import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
    accountActions,
    addAddress,
    address,
    addressActions,
    addressService,
    addZone,
    checkoutActions,
    details,
    place,
    prisma,
    run,
    signUp,
} from "./helpers.mjs";
import { stop } from "./setup.mjs";

const cheap = { latitude: 5, longitude: 5 };
const expensive = { latitude: 25, longitude: 25 };
const inactive = { latitude: 45, longitude: 45 };
const overlap = { latitude: 65, longitude: 65 };
const outside = { latitude: 80, longitude: 80 };

const input = (location) => ({ ...place, ...details, ...location });
const saved = (customerId) => prisma.address.findMany({ where: { customerId }, include: { zone: true } });
const feeOf = ({ zone }) => zone?.deliveryFee.toNumber() ?? null;

// The three ways to add an address
const createWith = {
    api: ({ bearer }, location) => address("POST", "", { headers: bearer, body: input(location) }),
    "checkout page": ({ cookie }, location) =>
        run(cookie, () => addressActions.createAddress(input(location), "checkout")),
    "account page": ({ cookie }, location) => run(cookie, () => addressActions.createAddress(input(location), "account")),
};

before(async () => {
    await addZone(0, 10, 20);
    await addZone(20, 30, 35);
    await addZone(40, 50, 50, false);
    await addZone(60, 70, 10);
    await addZone(62, 72, 15);
});
after(() => stop(prisma));

test("every entry point saves the same address with the same zone and fee", async () => {
    const rows = [];
    for (const create of Object.values(createWith)) {
        const user = await signUp();
        await create(user, expensive);
        const [row, ...others] = await saved(user.id);
        assert.equal(others.length, 0);
        assert.equal(feeOf(row), 35);
        const { id, customerId, createdAt, updatedAt, ...rest } = row;
        assert.equal(customerId, user.id);
        assert.ok(id && createdAt && updatedAt);
        rows.push(rest);
    }
    assert.deepEqual(rows[1], rows[0]);
    assert.deepEqual(rows[2], rows[0]);
});

for (const [status, location] of Object.entries({ outside, ambiguous: overlap })) {
    test(`a place that is ${status} is refused for delivery, but the account page keeps it without a zone`, async () => {
        const user = await signUp();
        assert.equal((await createWith.api(user, location)).status, 422);
        assert.deepEqual(await createWith["checkout page"](user, location), { error: status });
        assert.equal((await saved(user.id)).length, 0);

        assert.deepEqual(await createWith["account page"](user, location), { error: null });
        const [row] = await saved(user.id);
        assert.equal(row.zoneId, null);
        const [shown] = await run(user.cookie, () => checkoutActions.getSavedAddresses());
        assert.equal(shown.deliveryFee, null);
    });
}

test("an inactive zone doesn't count, and an address in one loses its fee", async () => {
    const user = await signUp();
    assert.equal((await createWith.api(user, inactive)).status, 422);

    const zone = await addZone(100, 110, 99);
    await prisma.address.create({ data: { ...place, customerId: user.id, zoneId: zone.id } });
    assert.equal((await addressService.getCustomerAddresses(user.id))[0].deliveryFee, 99);
    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { isActive: false } });
    assert.equal((await addressService.getCustomerAddresses(user.id))[0].deliveryFee, null);
});

test("a zone or fee from the client is ignored", async () => {
    const zone = await prisma.deliveryZone.findFirst({ where: { deliveryFee: 35 } });
    const extra = { ...cheap, zoneId: zone.id, deliveryFee: 0 };
    for (const create of Object.values(createWith)) {
        const user = await signUp();
        await create(user, extra);
        assert.equal(feeOf((await saved(user.id))[0]), 20);
    }
});

test("moving an address changes its zone and fee everywhere", async () => {
    const user = await signUp();
    const id = await addAddress(user);

    const moved = await address("PATCH", `?id=${id}`, { headers: user.bearer, body: expensive });
    assert.equal(moved.data.address.deliveryFee, 35);

    await run(user.cookie, () => addressActions.updateAddress(id, input(cheap)));
    assert.equal(feeOf((await saved(user.id))[0]), 20);

    // The old zone must not stay when the new place has none
    await run(user.cookie, () => addressActions.updateAddress(id, input(outside)));
    assert.equal((await saved(user.id))[0].zoneId, null);
});

test("editing details keeps the same record, place and zone", async () => {
    const user = await signUp();
    const id = await addAddress(user);
    const [before] = await saved(user.id);
    // What the edit page loads, then sends back with a few changed fields
    const { deliveryFee, ...loaded } = await addressService.getCustomerAddress(user.id, id);
    assert.equal(deliveryFee, 20);

    const values = { ...loaded, label: "Work", floor: "3" };
    assert.deepEqual(await run(user.cookie, () => addressActions.updateAddress(id, values)), { error: null });
    const [row, ...others] = await saved(user.id);
    assert.equal(others.length, 0);
    const { updatedAt, zone, ...rest } = row;
    const { updatedAt: oldUpdatedAt, zone: oldZone, ...oldRest } = before;
    assert.deepEqual(rest, { ...oldRest, label: "Work", floor: "3" });
    assert.ok(updatedAt >= oldUpdatedAt && zone.id === oldZone.id);
});

test("a refused move changes nothing", async () => {
    const user = await signUp();
    const id = await addAddress(user);
    const body = { label: "Moved", ...outside };
    assert.equal((await address("PATCH", `?id=${id}`, { headers: user.bearer, body })).status, 422);
    const [row] = await saved(user.id);
    assert.equal(row.label, "Home");
    assert.equal(feeOf(row), 20);
});

test("an update without a location keeps the zone and the fields that weren't sent", async () => {
    const user = await signUp();
    const id = await addAddress(user);
    await address("PATCH", `?id=${id}`, { headers: user.bearer, body: { floor: "3" } });
    const { data } = await address("PATCH", `?id=${id}`, { headers: user.bearer, body: { label: "Work" } });
    assert.equal(data.address.floor, "3");
    assert.equal(data.address.deliveryFee, 20);
});

test("the service only reaches the customer's own addresses", async () => {
    const owner = await signUp();
    const other = await signUp();
    const id = await addAddress(owner);
    const notFound = { name: "ServiceError", code: "not-found" };

    assert.equal((await addressService.getCustomerAddress(owner.id, id)).id, id);
    for (const [customerId, addressId] of [[other.id, id], [owner.id, "missing"]]) {
        assert.equal(await addressService.getCustomerAddress(customerId, addressId), null);
        await assert.rejects(addressService.updateCustomerAddress(customerId, addressId, { label: "x" }), notFound);
        await assert.rejects(addressService.deleteCustomerAddress(customerId, addressId), notFound);
    }
    assert.equal((await saved(owner.id))[0].label, "Home");
});

test("a missing address is a safe 404, or a failed result on the web", async () => {
    const { bearer, cookie } = await signUp();
    const notFound = { error: "Address not found" };
    const patch = await address("PATCH", "?id=missing", { headers: bearer, body: { label: "x" } });
    const remove = await address("DELETE", "?id=missing", { headers: bearer });
    assert.deepEqual([patch.status, patch.data], [404, notFound]);
    assert.deepEqual([remove.status, remove.data], [404, notFound]);
    assert.deepEqual(await run(cookie, () => accountActions.deleteAddress("missing")), { error: "failed" });
    assert.deepEqual(await run(cookie, () => addressActions.updateAddress("missing", input(cheap))), { error: "not-found" });
});

test("bad input is refused the same way everywhere", async () => {
    const user = await signUp();
    const bad = [{ label: " " }, { label: "x".repeat(51) }, { formattedAddress: "x".repeat(501) }, { latitude: 91 }, { floor: 3 }];
    for (const change of bad) {
        assert.equal((await createWith.api(user, change)).status, 400);
        assert.deepEqual(await createWith["checkout page"](user, change), { error: "invalid" });
        assert.deepEqual(await createWith["account page"](user, change), { error: "invalid" });
    }
    assert.deepEqual(await run(user.cookie, () => accountActions.deleteAddress({ not: "" })), { error: "invalid" });
    for (const from of [undefined, "https://example.com"]) {
        assert.deepEqual(await run(user.cookie, () => addressActions.createAddress(input(cheap), from)), { error: "invalid" });
    }
    assert.equal((await saved(user.id)).length, 0);
    assert.deepEqual(await run(user.cookie, () => addressActions.updateAddress({ not: "" }, input(cheap))), { error: "invalid" });
    const id = await addAddress(user);
    for (const body of [{}, { customerId: "x" }, { latitude: 5 }, null]) {
        assert.equal((await address("PATCH", `?id=${id}`, { headers: user.bearer, body })).status, 400);
    }
    assert.equal((await address("DELETE", "", { headers: user.bearer })).status, 400);
});

test("the API response keeps its shape", async () => {
    const { bearer } = await signUp();
    const id = await addAddress({ bearer });
    const expected = {
        id, ...place, deliveryFee: 20,
        buildingNumber: null, floor: null, apartment: null, landmark: null, deliveryNotes: null,
    };
    assert.deepEqual((await address("GET", "", { headers: bearer })).data, { addresses: [expected] });
    assert.deepEqual((await address("DELETE", `?id=${id}`, { headers: bearer })).data, { id });
});

test("the account page shows the oldest first, checkout and the API the newest", async () => {
    const user = await signUp();
    const first = await addAddress(user);
    const second = await addAddress(user);
    const ids = (addresses) => addresses.map(({ id }) => id);
    assert.deepEqual(ids(await addressService.getCustomerAddresses(user.id, "oldest")), [first, second]);
    assert.deepEqual(ids(await run(user.cookie, () => checkoutActions.getSavedAddresses())), [second, first]);
    assert.deepEqual(ids((await address("GET", "", { headers: user.bearer })).data.addresses), [second, first]);
});

test("without any active zone delivery is refused as unconfigured", async () => {
    await prisma.deliveryZone.updateMany({ data: { isActive: false } });
    const user = await signUp();
    assert.equal((await createWith.api(user, cheap)).status, 422);
    assert.deepEqual(await createWith["checkout page"](user, cheap), { error: "unconfigured" });
    assert.deepEqual(await createWith["account page"](user, cheap), { error: null });
});
