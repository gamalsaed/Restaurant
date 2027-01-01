// Coupons on the server: what they take off, who can use them and when, and the staff API
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { seedMenu } from "./fixtures.mjs";
import { addAddress, addZone, adminOrderDetails, orderAction, placeOrder, prisma, send, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const previewRoute = await load("app/api/checkout/coupon/route.ts");
const couponsRoute = await load("app/api/admin/coupons/route.ts");
const couponRoute = await load("app/api/admin/coupons/[couponId]/route.ts");
const { priceCheckout } = await load("shared/_utils/checkout-pricing.utils.ts");
const { getToday } = await load("app/[locale]/(admin)/admin/orders/_utils/orders-filters.utils.ts");

const settings = { nameAr: "البيضا", isOpen: true, minimumOrderAmount: 0, notifyNewOrders: false, timezone: "Africa/Cairo" };
let menu, admin, count = 0;

before(async () => {
    menu = await seedMenu();
    await addZone(0, 10, 25);
    admin = await signUp({ role: "admin", name: "Maryam" });
});
beforeEach(() => setRestaurant());
after(() => stop(prisma));

const setRestaurant = (data = {}) =>
    prisma.restaurantSettings.upsert({ where: { id: "restaurant" }, create: { ...settings, ...data }, update: { ...settings, ...data } });

// Wrong codes are counted for each customer, so each test has its own
async function newCustomer() {
    const customer = await signUp({ phoneNumber: `011${String(++count).padStart(8, "0")}`, name: "Nour Ahmed" });
    return { ...customer, addressId: await addAddress(customer) };
}
const addCoupon = (code, data) =>
    prisma.coupon.create({ data: { code, type: "PERCENT", value: 10, startsOn: new Date("2000-01-01"), endsOn: new Date("2999-12-31"), ...data } });

const cartItem = (changes) => ({
    productSlug: "hawawshi", variantId: menu.hawawshi.spicy, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1, ...changes,
});
// 2 x 60, so 10% is 12
const twoItems = () => [cartItem({ quantity: 2 })];
const place = (customer, changes, headers = customer.cookie) =>
    placeOrder({ headers, body: { submissionKey: randomUUID(), addressId: customer.addressId, buildingNumber: "12", items: twoItems(), ...changes } });
const preview = (customer, couponCode, items = twoItems(), headers = customer.cookie) =>
    send(previewRoute, "POST", "/checkout/coupon", { headers, body: { couponCode, items } });

async function placed(request) {
    const { status, data } = await request;
    assert.equal(status, 201, JSON.stringify(data));
    return data.data;
}
async function refused(request, code, status = 422) {
    const result = await request;
    assert.deepEqual([result.status, result.data.code], [status, code], JSON.stringify(result.data));
    return result.data;
}
const ordersOf = ({ id }) => prisma.order.count({ where: { customerId: id } });

// ---------- What it takes off ----------

const now = Date.now();
const product = (slug, basePrice, changes) => ({
    slug, productId: slug, nameAr: slug, nameEn: null, categoryNameAr: "قسم", pricingType: "FIXED", basePrice, priceVerified: true,
    isAvailable: true, isCombo: false, discountPercent: null, discountStartsAt: null, discountEndsAt: null, variants: [], extras: [], ...changes,
});
const terms = (type, value, changes) => ({ type, value, maxDiscount: null, minimumOrder: null, ...changes });
const priceOf = (products, coupon, fee = 25) => {
    const items = products.map(({ slug, extras }) => ({
        productSlug: slug, variantId: null, weightGrams: null, extraSlugs: extras.map((extra) => extra.slug), customerNotes: null, quantity: 1,
    }));
    const { discount, total } = priceCheckout(items, products, fee, now, coupon);
    return [discount, total];
};

test("the agreed examples", () => {
    const mixed = [product("normal", 120), product("sale", 100, { discountPercent: 20 }), product("combo", 200, { isCombo: true })];
    assert.deepEqual(priceOf([product("normal", 120)], terms("PERCENT", 10)), ["12.00", "133.00"]);
    assert.deepEqual(priceOf(mixed, terms("PERCENT", 10)), ["12.00", "413.00"]);
    assert.deepEqual(priceOf([product("normal", 1000)], terms("PERCENT", 20, { maxDiscount: 100 })), ["100.00", "925.00"]);
    assert.deepEqual(priceOf([product("normal", 30)], terms("FIXED", 50)), ["30.00", "25.00"]);
    // 10% of 62 is 6.20. Only the discount needs rounding.
    assert.deepEqual(priceOf([product("normal", 62)], terms("PERCENT", 10), 0), ["6.00", "56.00"]);
    assert.deepEqual(priceOf([product("normal", 65)], terms("PERCENT", 10), 0), ["7.00", "58.00"]);
});

test("extras count, a sale that is over counts, and delivery never does", () => {
    const extras = [{ slug: "sauce", productId: "sauce", nameAr: "صوص", nameEn: null, price: 30, isAvailable: true }];
    assert.deepEqual(priceOf([product("normal", 70, { extras })], terms("PERCENT", 10), 1000), ["10.00", "1090.00"]);
    const over = product("sale", 100, { discountPercent: 20, discountStartsAt: new Date(now - 2000), discountEndsAt: new Date(now - 1000) });
    assert.deepEqual(priceOf([over], terms("PERCENT", 10), 0), ["10.00", "90.00"]);
});

test("the coupon's minimum is the food before the discount, with everything in it", () => {
    const combo = product("combo", 80, { isCombo: true });
    const coupon = terms("FIXED", 10, { minimumOrder: 100 });
    assert.deepEqual(priceOf([product("normal", 20), combo], coupon, 0), ["10.00", "90.00"]);
    assert.throws(() => priceOf([product("normal", 19), combo], coupon), { code: "COUPON_MINIMUM_NOT_REACHED", minimumOrderAmount: "100.00" });
});

test("a coupon that takes nothing off is refused", () => {
    for (const products of [[product("combo", 200, { isCombo: true })], [product("sale", 100, { discountPercent: 20 })], [product("cheap", 4)]]) {
        assert.throws(() => priceOf(products, terms("PERCENT", 10)), { code: "COUPON_NOT_APPLICABLE" });
    }
});

// ---------- Preview and order ----------

test("the preview and the order agree, by cookie and by Bearer", async () => {
    const coupon = await addCoupon("SAME10");
    const customer = await newCustomer();
    // The burger is on sale, so only the hawawshi counts
    const items = [...twoItems(), cartItem({ productSlug: "burger", variantId: menu.burger.double })];
    for (const headers of [customer.cookie, customer.bearer]) {
        const shown = await preview(customer, " same١٠ ", items, headers);
        assert.deepEqual([shown.status, shown.data], [200, { success: true, data: { couponCode: "SAME10", subtotal: "246.00", discount: "12.00" } }]);
        assert.equal(shown.headers.get("cache-control"), "private, no-store");
        const order = await placed(place(customer, { items, couponCode: "same10", expectedSubtotal: "246.00", expectedDiscount: "12.00" }, headers));
        assert.deepEqual([order.subtotal, order.couponCode, order.discount, order.deliveryFee, order.total], ["246.00", "SAME10", "12.00", "25.00", "259.00"]);
        const saved = await prisma.order.findUnique({ where: { id: order.id } });
        assert.deepEqual([saved.couponId, Number(saved.discount)], [coupon.id, 12]);
        const { data } = await adminOrderDetails(order.id, { headers: admin.cookie });
        assert.deepEqual([data.data.couponCode, data.data.discount, data.data.total], ["SAME10", "12.00", "259.00"]);
    }
});

test("a preview holds nothing, and only a customer gets one", async () => {
    await addCoupon("PREVIEW", { maxUses: 1 });
    const [first, second] = [await newCustomer(), await newCustomer()];
    for (const customer of [first, first, second]) assert.equal((await preview(customer, "PREVIEW")).status, 200);
    assert.equal((await preview(first, "PREVIEW", twoItems(), {})).status, 401);
    assert.equal((await preview(admin, "PREVIEW")).status, 403);
    for (const items of [[], undefined]) assert.equal((await preview(first, "PREVIEW", items ?? [{ price: 1 }])).status, 400);
});

test("the discount the customer sends is only compared, never used", async () => {
    await addCoupon("SEEN10");
    const customer = await newCustomer();
    const old = await ordersOf(customer);
    for (const expectedDiscount of [undefined, "120.00", "11.99", "0.00"]) {
        await refused(place(customer, { couponCode: "SEEN10", expectedDiscount }), "COUPON_DISCOUNT_CHANGED", 409);
    }
    // A discount without a coupon is not one either
    await refused(place(customer, { expectedDiscount: "12.00" }), "COUPON_DISCOUNT_CHANGED", 409);
    assert.equal(await ordersOf(customer), old);
});

test("a price that changed during checkout is never charged silently", async () => {
    const customer = await newCustomer();
    await prisma.productVariant.update({ where: { id: menu.hawawshi.spicy }, data: { price: 70 } });
    try {
        await refused(place(customer, { expectedSubtotal: "120.00" }), "ORDER_PRICE_CHANGED", 409);
        assert.equal(await ordersOf(customer), 0);
        assert.equal((await placed(place(customer, { expectedSubtotal: "140.00" }))).subtotal, "140.00");
        // An app from before this doesn't say what it showed
        const old = await placed(place(customer));
        assert.deepEqual([old.subtotal, old.couponCode, old.discount, old.total], ["140.00", null, "0.00", "165.00"]);
    } finally {
        await prisma.productVariant.update({ where: { id: menu.hawawshi.spicy }, data: { price: 60 } });
    }
});

test("two prices that change and give the same subtotal are noticed too", async () => {
    const customer = await newCustomer();
    const { regular, spicy } = menu.hawawshi;
    const setPrices = (first, second) =>
        prisma.$transaction([[spicy, first], [regular, second]].map(([id, price]) => prisma.productVariant.update({ where: { id }, data: { price } })));
    const submissionKey = randomUUID();
    const order = { items: [cartItem(), cartItem({ variantId: regular })], expectedSubtotal: "120.00" };
    const seen = { ...order, submissionKey, expectedLineTotals: ["60.00", "60.00"] };
    const first = await placed(place(customer, seen));
    await setPrices(70, 50);
    try {
        // An order that is already saved comes back, whatever the prices are now
        const again = await place(customer, seen);
        assert.deepEqual([again.status, again.data.data.id], [200, first.id]);

        // The old prices, the new ones in the wrong place, and not one for each item
        for (const expectedLineTotals of [["60.00", "60.00"], ["50.00", "70.00"], ["70.00"], ["70.00", "50.00", "0.00"], []]) {
            await refused(place(customer, { ...order, expectedLineTotals }), "ORDER_PRICE_CHANGED", 409);
        }
        for (const expectedLineTotals of ["70.00", [70, 50], ["70.00", "-50.00"], Array(51).fill("1.00")]) {
            assert.equal((await place(customer, { ...order, expectedLineTotals })).status, 400);
        }
        assert.equal(await ordersOf(customer), 1);

        // "70" is the same amount as "70.00"
        const { id } = await placed(place(customer, { ...order, expectedLineTotals: ["70", "50.00"] }));
        const items = await prisma.orderItem.findMany({ where: { orderId: id }, select: { variantId: true, lineTotal: true } });
        assert.deepEqual(Object.fromEntries(items.map(({ variantId, lineTotal }) => [variantId, lineTotal.toFixed(2)])), { [spicy]: "70.00", [regular]: "50.00" });
        // An app from before this only sends the subtotal, and still orders
        await placed(place(customer, order));
    } finally {
        await setPrices(60, 60);
    }
});

test("the restaurant's minimum is compared before the discount too", async () => {
    await addCoupon("MINIMUM", { type: "FIXED", value: 50 });
    const customer = await newCustomer();
    await setRestaurant({ minimumOrderAmount: 120 });
    const order = await placed(place(customer, { couponCode: "MINIMUM", expectedDiscount: "50.00" }));
    assert.equal(order.total, "95.00");
});

// ---------- When and how many times ----------

test("both days are included, in the restaurant's timezone", async () => {
    const customer = await newCustomer();
    for (const timezone of ["Africa/Cairo", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
        await setRestaurant({ timezone });
        const today = Date.parse(getToday(timezone));
        const day = (days) => new Date(today + days * 24 * 60 * 60 * 1000);
        for (const [from, to, isOn] of [[0, 0, true], [-3, 0, true], [0, 3, true], [1, 3, false], [-3, -1, false]]) {
            const { id, code } = await addCoupon(`DAY${++count}`, { startsOn: day(from), endsOn: day(to) });
            if (isOn) assert.equal((await preview(customer, code)).status, 200, `${timezone} ${from} ${to}`);
            else await refused(preview(customer, code), "COUPON_NOT_AVAILABLE");
            await prisma.coupon.delete({ where: { id } });
        }
    }
});

test("a coupon that ends or is turned off after the preview stops the order", async () => {
    const coupon = await addCoupon("ENDING");
    const customer = await newCustomer();
    const order = { couponCode: "ENDING", expectedDiscount: "12.00" };
    assert.equal((await preview(customer, "ENDING")).status, 200);
    for (const data of [{ isActive: false }, { isActive: true, endsOn: new Date("2001-01-01") }]) {
        await prisma.coupon.update({ where: { id: coupon.id }, data });
        await refused(place(customer, order), "COUPON_NOT_AVAILABLE");
    }
    assert.equal(await ordersOf(customer), 0);
});

test("two customers and one last use make one order", async () => {
    const coupon = await addCoupon("LASTONE", { maxUses: 1 });
    const customers = [await newCustomer(), await newCustomer()];
    const results = await Promise.all(customers.map((customer) => place(customer, { couponCode: "LASTONE", expectedDiscount: "12.00" })));
    assert.deepEqual(results.map(({ status }) => status).sort(), [201, 422]);
    assert.equal(results.find(({ status }) => status === 422).data.code, "COUPON_NOT_AVAILABLE");
    assert.equal(await prisma.order.count({ where: { couponId: coupon.id } }), 1);
});

test("the same order sent again is one use, whatever happened to the coupon", async () => {
    const coupon = await addCoupon("REPLAY", { maxUses: 1, maxUsesPerCustomer: 1 });
    const customer = await newCustomer();
    const order = { submissionKey: randomUUID(), couponCode: "REPLAY", expectedDiscount: "12.00" };
    const first = await placed(place(customer, order));
    await prisma.coupon.update({ where: { id: coupon.id }, data: { isActive: false, value: 50 } });
    const again = await place(customer, order);
    assert.deepEqual([again.status, again.data.data], [200, { ...first, replayed: true }]);
    assert.equal(await ordersOf(customer), 1);
});

test("one customer's limit doesn't stop another", async () => {
    await addCoupon("ONCE", { maxUsesPerCustomer: 1 });
    const [first, second] = [await newCustomer(), await newCustomer()];
    const order = { couponCode: "ONCE", expectedDiscount: "12.00" };
    await placed(place(first, order));
    await refused(place(first, order), "COUPON_ALREADY_USED");
    await refused(preview(first, "ONCE"), "COUPON_ALREADY_USED");
    await placed(place(second, order));
});

test("a rejected or cancelled order gives its use back, a failed delivery doesn't", async () => {
    await addCoupon("GIVEBACK", { maxUses: 1 });
    const customer = await newCustomer();
    const order = { couponCode: "GIVEBACK", expectedDiscount: "12.00" };
    const first = await placed(place(customer, order));
    await refused(preview(customer, "GIVEBACK"), "COUPON_NOT_AVAILABLE");
    const rejected = await orderAction("reject", first.id, { headers: admin.cookie, body: { reason: "Too busy" } });
    assert.equal(rejected.status, 200, JSON.stringify(rejected.data));

    const second = await placed(place(customer, order));
    for (const [status, isFree] of [["IN_PROGRESS", false], ["OUT_FOR_DELIVERY", false], ["FAILED_DELIVERY", false], ["DELIVERED", false], ["CANCELLED", true]]) {
        await prisma.order.update({ where: { id: second.id }, data: { status } });
        assert.equal((await preview(customer, "GIVEBACK")).status, isFree ? 200 : 422, status);
    }
});

test("codes can't be guessed, and a wrong one doesn't say why", async () => {
    await addCoupon("SECRET10");
    await addCoupon("TURNEDOFF", { isActive: false });
    const [guesser, other] = [await newCustomer(), await newCustomer()];
    // Good ones are not counted
    for (let i = 0; i < 12; i++) assert.equal((await preview(guesser, "SECRET10")).status, 200);
    const answers = new Set();
    for (let i = 0; i < 10; i++) {
        const { status, data } = await preview(guesser, i ? `WRONG${i}` : "TURNEDOFF");
        assert.equal(status, 422);
        answers.add(JSON.stringify(data));
    }
    assert.equal(answers.size, 1);
    // Now the right one doesn't help, not through an order either
    await refused(preview(guesser, "SECRET10"), "COUPON_RATE_LIMITED", 429);
    await refused(place(guesser, { couponCode: "SECRET10", expectedDiscount: "12.00" }), "COUPON_RATE_LIMITED", 429);
    assert.equal((await placed(place(guesser))).discount, "0.00");
    assert.equal((await preview(other, "SECRET10")).status, 200);
});

// ---------- The staff API ----------

const newCoupon = (changes) => ({
    code: "STAFF", type: "PERCENT", value: 10, maxDiscount: null, minimumOrder: null, startsOn: "2027-01-01", endsOn: "2027-01-31",
    maxUses: null, maxUsesPerCustomer: null, ...changes,
});
const create = (body, headers = admin.cookie) => send(couponsRoute, "POST", "/admin/coupons", { headers, body });
const change = (couponId, body, headers = admin.cookie) =>
    send(couponRoute, "PATCH", `/admin/coupons/${couponId}`, { headers, body, params: { couponId } });
const list = async () => (await send(couponsRoute, "GET", "/admin/coupons", { headers: admin.cookie })).data.data;
const history = (entityId) => prisma.auditEvent.findMany({ where: { entity: "COUPON", entityId }, orderBy: { createdAt: "asc" } });

test("a new coupon is saved once under one spelling, with its entry in the history", async () => {
    const { status, data } = await create(newCoupon({ code: " ramadan٢٠ ", value: 20, maxDiscount: 100 }));
    assert.equal(status, 201);
    const { id, code, isActive, uses } = data.data;
    assert.deepEqual([code, isActive, uses], ["RAMADAN20", true, 0]);
    await refused(create(newCoupon({ code: "Ramadan20" })), "COUPON_CODE_TAKEN", 409);

    const [event, ...others] = await history(id);
    assert.deepEqual([event.action, event.entityName, event.actorName, others.length], ["CREATED", "RAMADAN20", "Maryam", 0]);
    const saved = Object.fromEntries(event.changes.map(({ field, to }) => [field, to]));
    assert.deepEqual([saved.couponPercent, saved.couponMaxDiscount, saved.couponEndsOn], [20, 100, "2027-01-31"]);
});

test("terms that make no sense are refused", async () => {
    const old = await prisma.coupon.count();
    for (const bad of [
        { code: "AB" }, { code: "A B C" }, { code: "خصم" }, { code: "A".repeat(21) }, { value: 0 }, { value: 101 }, { value: 10.5 }, { value: "10" },
        { type: "FIXED", maxDiscount: 5 }, { type: "FREE" }, { maxDiscount: 0 }, { minimumOrder: -1 }, { maxUses: 1.5 }, { maxUsesPerCustomer: 0 },
        { endsOn: "2026-12-31" }, { startsOn: "2027-02-30" }, { endsOn: null }, { isActive: false }, { id: "x" },
    ]) {
        assert.equal((await create(newCoupon(bad))).status, 400, JSON.stringify(bad));
    }
    assert.equal(await prisma.coupon.count(), old);
});

test("an edit needs the version it was opened with, never touches the code or old orders", async () => {
    const { data } = await create(newCoupon({ code: "EDITED", startsOn: "2000-01-01", endsOn: "2999-12-31" }));
    const { id, version } = data.data;
    const customer = await newCustomer();
    const order = await placed(place(customer, { couponCode: "EDITED", expectedDiscount: "12.00" }));

    const { code, ...terms } = newCoupon({ value: 50, startsOn: "2000-01-01", endsOn: "2999-12-31" });
    assert.equal((await change(id, { code, ...terms, expected: { version } })).status, 400);
    assert.equal((await change(id, { value: 50, expected: { version } })).status, 400);
    assert.equal((await change(id, terms)).status, 400);
    assert.equal((await change("missing", { ...terms, expected: { version } })).status, 404);

    const edited = await change(id, { ...terms, expected: { version } });
    assert.deepEqual([edited.status, edited.data.data.code, edited.data.data.value, edited.data.data.uses], [200, "EDITED", 50, 1]);
    await refused(change(id, { isActive: false, expected: { version } }), "COUPON_CHANGED", 409);

    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    assert.deepEqual([Number(saved.discount), Number(saved.total)], [12, 133]);
    // The next order was still showing the old discount
    await refused(place(customer, { couponCode: "EDITED", expectedDiscount: "12.00" }), "COUPON_DISCOUNT_CHANGED", 409);

    const off = await change(id, { isActive: false, expected: { version: edited.data.data.version } });
    assert.deepEqual([off.data.data.isActive, off.data.data.state, off.data.data.value], [false, "DISABLED", 50]);
    const [, terms50, turnedOff] = await history(id);
    assert.deepEqual(terms50.changes, [{ field: "couponPercent", from: 10, to: 50 }]);
    assert.deepEqual(turnedOff.changes, [{ field: "isActive", from: true, to: false }]);
});

test("the list says what each coupon is today, and counts only real uses", async () => {
    const [active, upcoming, expired, off] = await Promise.all([
        addCoupon("LISTON"), addCoupon("LISTSOON", { startsOn: new Date("2999-01-01") }),
        addCoupon("LISTOVER", { endsOn: new Date("2001-01-01") }), addCoupon("LISTOFF", { isActive: false }),
    ]);
    const customer = await newCustomer();
    for (const status of ["DELIVERED", "CANCELLED"]) {
        const { id } = await placed(place(customer, { couponCode: "LISTON", expectedDiscount: "12.00" }));
        await prisma.order.update({ where: { id }, data: { status } });
    }
    const coupons = await list();
    const get = ({ id }) => coupons.find((coupon) => coupon.id === id);
    assert.deepEqual([active, upcoming, expired, off].map((coupon) => get(coupon).state), ["ACTIVE", "UPCOMING", "EXPIRED", "DISABLED"]);
    assert.equal(get(active).uses, 1);
});
