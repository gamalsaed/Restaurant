// Two people at the same moment, on a real PostgreSQL. The in-memory database has one connection, so nothing ever waits
// there and these are skipped. To run them: TEST_DATABASE_URL with an empty, throwaway database on this computer.
// Another connection holds a lock until everybody waits, so the requests always meet and the order is known
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { addCategory, addProduct, seedMenu } from "./fixtures.mjs";
import {
    addAddress, addZone, adminCategories, adminProduct, categoryStatus, placeOrder, prisma, publishNewProduct, signUp,
} from "./helpers.mjs";
import { stop } from "./setup.mjs";

const realUrl = process.env.TEST_DATABASE_URL;
const options = { skip: !realUrl && "needs TEST_DATABASE_URL, a real and empty PostgreSQL", timeout: 60_000 };
let menu, admin, other, combos, count = 0;

before(async () => {
    if (!realUrl) return;
    menu = await seedMenu();
    combos = await addCategory("combos", "كومبو", "Combos", { displayOrder: 50 });
    await addZone(0, 10, 25);
    await prisma.restaurantSettings.create({
        data: { nameAr: "البيضا", isOpen: true, minimumOrderAmount: 0, notifyNewOrders: false, timezone: "Africa/Cairo" },
    });
    [admin, other] = [await signUp({ role: "admin" }), await signUp({ role: "admin" })];
});
after(() => stop(prisma));

// Sends each request only when the ones before it are waiting, then lets them all go. Answers come back in the same order
async function whileLocked([sql, ...values], requests) {
    const holder = new pg.Client({ connectionString: realUrl });
    await holder.connect();
    const sent = [];
    try {
        await holder.query("BEGIN");
        await holder.query(sql, values);
        for (const request of requests) {
            sent.push(request());
            // A failure is read below with the others, it must not stop the process before that
            sent.at(-1).catch(() => {});
            await waitUntilWaiting(holder, sent.length);
        }
        await holder.query("COMMIT");
        return await Promise.all(sent);
    } finally {
        // Ends the lock too when something above failed
        await holder.end();
        await Promise.allSettled(sent);
    }
}
// Short enough for the 5 seconds a Prisma transaction gets
async function waitUntilWaiting(holder, expected) {
    let waiting;
    for (const deadline = Date.now() + 3000; Date.now() < deadline; await sleep(20)) {
        const { rows } = await holder.query("SELECT COUNT(DISTINCT pid)::int AS waiting FROM pg_locks WHERE NOT granted");
        waiting = rows[0].waiting;
        if (waiting === expected) return;
    }
    assert.fail(`${waiting} requests are waiting, not ${expected}`);
}
const codes = (results) => results.map(({ status, data }) => data?.code ?? status);

// ---------- The last use of a coupon ----------

const couponLock = (code) => ['SELECT 1 FROM "Coupon" WHERE "code" = $1 FOR UPDATE', code];
const addCoupon = (code, data) =>
    prisma.coupon.create({
        data: { code, type: "PERCENT", value: 10, startsOn: new Date("2000-01-01"), endsOn: new Date("2999-12-31"), ...data },
    });
async function newCustomer() {
    const customer = await signUp({ phoneNumber: `011${String(++count).padStart(8, "0")}`, name: "Nour Ahmed" });
    return { ...customer, addressId: await addAddress(customer) };
}
// 2 x 60, so 10% is 12
const order = (customer, couponCode, submissionKey = randomUUID()) =>
    placeOrder({
        headers: customer.cookie,
        body: {
            submissionKey, addressId: customer.addressId, buildingNumber: "12", couponCode, expectedSubtotal: "120.00", expectedDiscount: "12.00",
            items: [{ productSlug: "hawawshi", variantId: menu.hawawshi.spicy, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 2 }],
        },
    });
const usesOf = (coupon) => prisma.order.count({ where: { couponId: coupon.id } });

test("two customers and the last use: one order, and the other customer has none", options, async () => {
    const coupon = await addCoupon("LAST", { maxUses: 1 });
    const customers = [await newCustomer(), await newCustomer()];
    const results = await whileLocked(couponLock("LAST"), customers.map((customer) => () => order(customer, "LAST")));
    assert.deepEqual(codes(results).map(String).sort(), ["201", "COUPON_NOT_AVAILABLE"]);
    assert.equal(await usesOf(coupon), 1);
    for (const [index, { id }] of customers.entries()) {
        assert.equal(await prisma.order.count({ where: { customerId: id } }), results[index].status === 201 ? 1 : 0);
    }
});

test("two orders of one customer, allowed one use: one order", options, async () => {
    const coupon = await addCoupon("ONCE", { maxUsesPerCustomer: 1 });
    const customer = await newCustomer();
    const send = () => order(customer, "ONCE");
    const results = await whileLocked(couponLock("ONCE"), [send, send]);
    assert.deepEqual(codes(results).map(String).sort(), ["201", "COUPON_ALREADY_USED"]);
    assert.equal(await usesOf(coupon), 1);
});

test("the same order sent twice with the last use: both answers are that one order", options, async () => {
    const coupon = await addCoupon("TWICE", { maxUses: 1 });
    const customer = await newCustomer();
    const key = randomUUID();
    const send = () => order(customer, "TWICE", key);
    const results = await whileLocked(couponLock("TWICE"), [send, send]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 201]);
    assert.equal(results[0].data.data.id, results[1].data.data.id);
    assert.equal(await usesOf(coupon), 1);
});

// ---------- Categories and products ----------

// The same number as lockProducts
const productsLock = ["SELECT pg_advisory_xact_lock(7340021)"];
const findCategory = ({ id }) => prisma.category.findUnique({ where: { id } });
const findProduct = ({ id }) => prisma.product.findUnique({ where: { id } });
const newCategory = () => addCategory(`race-${++count}`, `قسم ${count}`, null, { displayOrder: 100 + count });
const newProduct = (category, data) =>
    addProduct(category, { slug: `race-product-${++count}`, nameAr: `صنف ${count}`, basePrice: 50, ...data });
const turnOff = ({ id, updatedAt }) =>
    categoryStatus(id, { headers: other.cookie, body: { isActive: false, updatedAt: updatedAt.toISOString() } });
const save = ({ id, updatedAt }, changes) =>
    adminProduct("PATCH", id, { headers: admin.cookie, body: { ...changes, updatedAt: updatedAt.toISOString() } });
// Every category, the last one first. Returns the new order next to the request
async function reverseCategories() {
    const saved = await prisma.category.findMany({ orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }], select: { id: true } });
    const expectedIds = saved.map(({ id }) => id);
    const ids = expectedIds.toReversed();
    return { ids, send: () => adminCategories("PUT", "", { headers: other.cookie, body: { ids, expectedIds } }) };
}
const savedOrder = async () =>
    (await prisma.category.findMany({ orderBy: { displayOrder: "asc" }, select: { id: true } })).map(({ id }) => id);

for (const isSaveFirst of [true, false]) {
    const first = isSaveFirst ? "the save" : "the category";
    const inTurn = (saving, category) => (isSaveFirst ? [saving, category] : [category, saving]);

    test(`a category is turned off while its product is saved, ${first} first: both stay, its combo stops once`, options, async () => {
        const category = await newCategory();
        const [main, side] = [await newProduct(category), await newProduct(category)];
        const made = await publishNewProduct({
            headers: admin.cookie,
            body: {
                nameAr: "كومبو", categoryId: combos.id, kind: "COMBO", basePrice: "90", confirmedPrice: "90", isAvailable: true,
                comboItems: [main, side].map(({ id }) => ({ productId: id, quantity: 1 })),
            },
        });
        assert.equal(made.status, 201, JSON.stringify(made.data));
        const comboId = made.data.data.id;

        const results = await whileLocked(productsLock, inTurn(() => save(main, { nameAr: "اسم جديد" }), () => turnOff(category)));
        assert.deepEqual(codes(results), [200, 200]);
        assert.equal((await findProduct(main)).nameAr, "اسم جديد");
        assert.equal((await findCategory(category)).isActive, false);
        assert.equal((await findProduct({ id: comboId })).comboStop, "BLOCKED");
        const events = await prisma.comboEvent.findMany({ where: { comboId }, select: { action: true } });
        assert.deepEqual(events, [{ action: "STOPPED" }]);
    });

    test(`a category is turned off while a product moves into it, ${first} first`, options, async () => {
        const [from, to] = [await newCategory(), await newCategory()];
        const product = await newProduct(from);
        const results = await whileLocked(productsLock, inTurn(() => save(product, { categoryId: to.id }), () => turnOff(to)));
        // Nothing moves into a category that is already off. One that moved before goes off with it
        assert.deepEqual(codes(results), isSaveFirst ? [200, 200] : [200, "CATEGORY_UNAVAILABLE"]);
        assert.equal((await findProduct(product)).categoryId, isSaveFirst ? to.id : from.id);
        assert.equal((await findCategory(to)).isActive, false);
    });

    test(`the categories are reordered while a product moves into one, ${first} first: both stay`, options, async () => {
        const [from, to] = [await newCategory(), await newCategory()];
        const product = await newProduct(from);
        const { ids, send } = await reverseCategories();
        const lock = ['SELECT 1 FROM "Category" WHERE "id" = $1 FOR UPDATE', to.id];
        const results = await whileLocked(lock, inTurn(() => save(product, { categoryId: to.id }), send));
        assert.deepEqual(codes(results), [200, 200]);
        assert.equal((await findProduct(product)).categoryId, to.id);
        assert.deepEqual(await savedOrder(), ids);
    });
}

test("a category is turned off, all are reordered and a product is saved, all at once: nothing is lost", options, async () => {
    const [off, to] = [await newCategory(), await newCategory()];
    const product = await newProduct(off);
    const { ids, send } = await reverseCategories();
    const results = await whileLocked(['LOCK TABLE "Category" IN SHARE ROW EXCLUSIVE MODE'], [
        () => turnOff(off), send, () => save(product, { categoryId: to.id }),
    ]);
    assert.deepEqual(codes(results), [200, 200, 200]);
    assert.equal((await findCategory(off)).isActive, false);
    assert.deepEqual(await savedOrder(), ids);
    assert.equal((await findProduct(product)).categoryId, to.id);
});

test("two products are moved to the first place: each has a place of its own", options, async () => {
    const category = await newCategory();
    const products = [];
    for (const displayOrder of [1, 2, 3]) products.push(await newProduct(category, { displayOrder }));
    const [one, two, three] = products;
    const toFirst = (product) => () => save(product, { displayOrder: 1 });
    assert.deepEqual(codes(await whileLocked(productsLock, [toFirst(three), toFirst(two)])), [200, 200]);
    const saved = await prisma.product.findMany({
        where: { categoryId: category.id }, orderBy: { displayOrder: "asc" }, select: { id: true, displayOrder: true },
    });
    assert.deepEqual(saved, [two, three, one].map(({ id }, index) => ({ id, displayOrder: index + 1 })));
});
