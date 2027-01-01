import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { createTranslator } from "next-intl";
import { addOrder, adminReport, exportReport, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { getReportRanges, toCsv } = await load("shared/_utils/admin-report.utils.ts");
const { getAdminReport } = await load("shared/_services/admin-report.service.ts");
const { getToday } = await load("app/[locale]/(admin)/admin/orders/_utils/orders-filters.utils.ts");

const cairo = { timeZone: "Africa/Cairo", currency: "EGP" };
let admin, customer, driverA, driverB;

const read = async (query = "") => {
    const { status, data } = await adminReport(query, { headers: admin.cookie });
    assert.equal(status, 200, query);
    return data.data;
};

async function addDriver(name, data) {
    const { id } = await signUp({ role: "driver", name, ...data });
    return prisma.driverProfile.create({ data: { userId: id } });
}

// Each item is [category, product name, line total, more fields]
const toItems = (items) => ({
    create: items.map(([categoryNameAr, productNameAr, lineTotal, data]) => ({
        categoryNameAr, productNameAr, lineTotal, unitPrice: lineTotal, quantity: 1, ...data,
    })),
});
const deliver = (deliveredAt, subtotal, items = [], data = {}) =>
    addOrder(customer.id, {
        status: "DELIVERED",
        createdAt: new Date(deliveredAt),
        deliveredAt: new Date(deliveredAt),
        subtotal,
        deliveryFee: 15,
        total: subtotal + 15,
        items: toItems(items),
        ...data,
    });
const addAttempts = async (order, attempts) => {
    for (const [i, [driver, status, completedAt, failureReason]] of attempts.entries()) {
        await prisma.deliveryAttempt.create({
            data: {
                orderId: order.id, driverId: driver.userId, attemptNumber: i + 1, status, failureReason,
                completedAt: completedAt && new Date(completedAt), assignedById: admin.id,
            },
        });
    }
};
async function clearOrders() {
    await prisma.deliveryAttempt.deleteMany();
    await prisma.orderItemExtra.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.orderAddress.deleteMany();
    await prisma.order.deleteMany();
}
const inTest = (name, run) =>
    test(name, async () => {
        await clearOrders();
        await run();
    });

// The real texts, because the tests' own translations leave out the driver's name and number
const messages = Object.fromEntries(
    ["ar", "en"].map((locale) => [locale, JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), "utf8"))]),
);
async function readDriverRows(query, locale) {
    globalThis.testTranslations = ({ locale, namespace }) => createTranslator({ locale, messages: messages[locale], namespace });
    try {
        const { status, text } = await exportReport(`${query}&locale=${locale}`, { headers: admin.cookie });
        assert.equal(status, 200);
        const rows = [...text.slice(1).matchAll(/((?:"(?:[^"]|"")*",?)+)\r\n/g)].map(([, row]) =>
            [...row.matchAll(/"((?:[^"]|"")*)"/g)].map(([, cell]) => cell.replaceAll('""', '"')));
        return rows.filter(([section]) => section === messages[locale].Admin.Reports.drivers.title).map(([, ...cells]) => cells);
    } finally {
        delete globalThis.testTranslations;
    }
}

before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp({ name: "Private Customer" });
    driverA = await addDriver("كريم حسن");
    driverB = await addDriver("محمود علي");
});
after(() => stop(prisma));

test("only an active admin can read or download, with the cookie or the token", async () => {
    const refused = async (user, status) => {
        for (const headers of user ? [user.cookie, user.bearer] : [{}, { authorization: "Bearer made-up" }]) {
            // Access is checked first, so a bad query gives nothing away
            for (const query of ["", "?period=year", "?role=admin"]) {
                for (const call of [adminReport, exportReport]) {
                    const result = await call(query, { headers });
                    assert.equal(result.status, status);
                    assert.equal(result.headers.get("cache-control"), "private, no-store");
                    assert.equal(result.headers.get("content-disposition"), null);
                    assert.deepEqual(Object.keys(result.data ?? JSON.parse(result.text)), ["error"]);
                }
            }
        }
    };
    await refused(null, 401);
    for (const data of [
        {}, { role: "driver" },
        { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() },
    ]) await refused(await signUp(data), 403);

    for (const headers of [admin.cookie, admin.bearer]) {
        for (const call of [adminReport, exportReport]) {
            const result = await call("", { headers });
            assert.equal(result.status, 200);
            assert.equal(result.headers.get("cache-control"), "private, no-store");
        }
    }
});

test("bad, repeated and future values are refused by both routes", async () => {
    const tomorrow = getToday("Africa/Cairo", new Date(Date.now() + 86_400_000));
    const bad = {
        date: ["date=", "date=today", "date=2026-02-29", "date=2026-6-1", "date=1999-12-31", `date=${tomorrow}`, "date=2026-06-01&date=2026-06-02", "date=2026-06-01'%20OR%201=1"],
        period: ["period=", "period=year", "period=WEEK", "period=day&period=day"],
    };
    for (const [field, queries] of Object.entries(bad)) {
        for (const query of queries) {
            const { status, data } = await adminReport(`?${query}`, { headers: admin.cookie });
            assert.equal(status, 400, query);
            assert.deepEqual(Object.keys(data.fields), [field], query);
            assert.equal((await exportReport(`?${query}`, { headers: admin.cookie })).status, 400, query);
        }
    }
    for (const query of ["locale=fr", "locale=", "locale=ar&locale=en"]) {
        assert.equal((await exportReport(`?${query}`, { headers: admin.cookie })).status, 400, query);
    }
    const defaults = await read();
    assert.deepEqual([defaults.date, defaults.period], [getToday("Africa/Cairo"), "week"]);
    assert.equal((await read("?date=2024-02-29&period=day")).date, "2024-02-29");
});

test("the week is Sunday to Saturday, and months and years end where they should", () => {
    assert.deepEqual(getReportRanges("2026-06-24"), {
        day: { from: "2026-06-24", to: "2026-06-24" },
        week: { from: "2026-06-21", to: "2026-06-27" },
        month: { from: "2026-06-01", to: "2026-06-30" },
    });
    assert.deepEqual(getReportRanges("2026-06-21").week, { from: "2026-06-21", to: "2026-06-27" });
    assert.deepEqual(getReportRanges("2026-06-27").week, { from: "2026-06-21", to: "2026-06-27" });
    assert.deepEqual(getReportRanges("2027-01-01").week, { from: "2026-12-27", to: "2027-01-02" });
    assert.deepEqual(getReportRanges("2026-12-31").month, { from: "2026-12-01", to: "2026-12-31" });
    assert.deepEqual(getReportRanges("2024-02-29").month, { from: "2024-02-01", to: "2024-02-29" });
});

inTest("a day starts and ends at the restaurant's midnight, also when the clock changes", async () => {
    const getDay = async (date, settings = cairo) => (await getAdminReport({ date, period: "day" }, settings)).sales.day;
    const cases = [
        // 24 April 2026 starts at 01:00 and lasts 23 hours, 29 October lasts 25
        ["2026-04-24", "2026-04-23T22:00:00Z", "2026-04-24T21:00:00Z"],
        ["2026-10-29", "2026-10-28T21:00:00Z", "2026-10-29T22:00:00Z"],
        ["2026-01-15", "2026-01-14T22:00:00Z", "2026-01-15T22:00:00Z"],
    ];
    for (const [date, start, end] of cases) {
        await clearOrders();
        const at = (value, ms) => new Date(new Date(value).getTime() + ms).toISOString();
        await deliver(at(start, -1), 1);
        await deliver(at(start, 0), 10);
        await deliver(at(end, -1), 100);
        await deliver(at(end, 0), 1000);
        assert.equal(await getDay(date), "110.00", date);
    }
    // 22:00 UTC on the 15th is still the 15th in New York
    assert.equal(await getDay("2026-01-15", { ...cairo, timeZone: "America/New_York" }), "1100.00");
});

inTest("sales are the items of delivered orders only, without the delivery fee", async () => {
    // One order of 60 + 40 and a fee of 15: sales 100, the customer pays 115
    const order = await deliver("2026-06-24T10:00:00Z", 100, [["مشويات", "كفتة", 60], ["مشروبات", "عصير", 40]], { number: 2001 });
    await addAttempts(order, [
        [driverA, "FAILED", "2026-06-24T08:00:00Z", "NO_ANSWER"],
        [driverB, "DELIVERED", "2026-06-24T10:00:00Z"],
    ]);
    await deliver("2026-06-22T10:00:00Z", 0.1, [["مشروبات", "ماء", 0.1]], { number: 2002, paymentStatus: "COLLECTED" });
    await deliver("2026-06-22T11:00:00Z", 0.2, [["مشروبات", "ماء", 0.2]], { number: 2003 });
    await deliver("2026-06-02T10:00:00Z", 50, [["مشويات", "كفتة", 50]], { number: 2004 });
    // Same week as 1 July, but another month
    await deliver("2026-07-01T10:00:00Z", 7, [["مشويات", "كفتة", 7]], { number: 2005 });
    for (const status of ["PENDING", "IN_PROGRESS", "OUT_FOR_DELIVERY", "FAILED_DELIVERY", "REJECTED", "CANCELLED"]) {
        // A delivery time alone doesn't make a sale
        await deliver("2026-06-24T10:00:00Z", 999, [["مشويات", "كفتة", 999]], { status });
    }

    const june = await read("?date=2026-06-24&period=week");
    assert.deepEqual(june.sales, { day: "100.00", week: "100.30", month: "150.30" });
    assert.deepEqual(june.categories, [{ name: "مشويات", total: "60.00" }, { name: "مشروبات", total: "40.30" }]);
    assert.deepEqual(june.recentOrders, [
        { number: 2001, total: "115.00", deliveredAt: "2026-06-24T10:00:00.000Z" },
        { number: 2003, total: "15.20", deliveredAt: "2026-06-22T11:00:00.000Z" },
    ]);
    // The week of 30 June ends in July, the month doesn't
    assert.deepEqual((await read("?date=2026-06-30&period=day")).sales, { day: "0.00", week: "7.00", month: "150.30" });
    assert.deepEqual((await read("?date=2026-07-01&period=day")).sales, { day: "7.00", week: "7.00", month: "7.00" });
});

inTest("sales are after the coupon, and the discounts have their own figure", async () => {
    const coupon = await prisma.coupon.create({ data: { code: "REPORT", type: "FIXED", value: 12, startsOn: new Date("2026-06-01"), endsOn: new Date("2026-06-30") } });
    const used = { couponId: coupon.id, couponCode: coupon.code, discount: 12, total: 103 };
    await deliver("2026-06-24T10:00:00Z", 100, [["مشويات", "كفتة", 100]], used);
    await deliver("2026-06-22T10:00:00Z", 50, [["مشويات", "كفتة", 50]]);
    // Nothing was sold here, so nothing was given away
    await deliver("2026-06-24T10:00:00Z", 100, [["مشويات", "كفتة", 100]], { ...used, status: "CANCELLED", deliveredAt: null });

    const report = await read("?date=2026-06-24&period=week");
    assert.deepEqual(report.sales, { day: "88.00", week: "138.00", month: "138.00" });
    assert.deepEqual(report.discounts, { day: "12.00", week: "12.00", month: "12.00" });
    // An order's discount isn't split between its items
    assert.deepEqual(report.categories, [{ name: "مشويات", total: "150.00" }]);
});

inTest("no recorded delivery is not the same as zero sales", async () => {
    await addOrder(customer.id, { createdAt: new Date("2026-06-24T10:00:00Z") });
    const empty = await read("?date=2026-06-24");
    assert.equal(empty.sales, null);
    assert.equal(empty.discounts, null);
    assert.equal(empty.failures, null);
    assert.equal(empty.drivers, null);
    assert.equal(empty.statuses.find(({ status }) => status === "PENDING").orders, 1);

    // Delivered, but nobody knows when: counted apart, never dated with another field
    await deliver("2026-06-24T10:00:00Z", 80, [["مشويات", "كفتة", 80]], { deliveredAt: null });
    const undated = await read("?date=2026-06-24");
    assert.equal(undated.sales, null);
    assert.equal(undated.undatedOrders, 1);
    assert.deepEqual(undated.categories, []);

    const order = await deliver("2026-05-01T10:00:00Z", 80);
    await addAttempts(order, [[driverA, "DELIVERED", "2026-05-01T10:00:00Z"]]);
    const zero = await read("?date=2026-06-24");
    assert.deepEqual(zero.sales, { day: "0.00", week: "0.00", month: "0.00" });
    assert.deepEqual(zero.drivers, { total: 0, list: [] });
    assert.deepEqual(zero.failures.map(({ orders }) => orders), [0, 0, 0]);
});

inTest("categories use the saved names and lines, the top three and the rest", async () => {
    await deliver("2026-06-24T10:00:00Z", 210.5, [
        // 350 g at 100 a kilo with an extra of 5, twice: the saved line is already 80
        ["مشويات", "كباب", 80, { quantity: 2, weightGrams: 350, unitPrice: 100, extras: { create: { nameAr: "طحينة", unitPrice: 5 } } }],
        ["سلطات", "سلطة", 50],
        ["حلويات", "كنافة", 50],
        ["مشروبات", "عصير", 20.25],
        ["مشروبات قديمة", "عصير", 10.25],
    ]);
    const { categories, sales } = await read("?date=2026-06-24&period=day");
    assert.deepEqual(categories, [
        { name: "مشويات", total: "80.00" },
        // Equal amounts go by name
        { name: "حلويات", total: "50.00" },
        { name: "سلطات", total: "50.00" },
        { name: null, total: "30.50" },
    ]);
    assert.equal(sales.day, "210.50");
});

inTest("products are ranked by the number of orders, not lines or pieces", async () => {
    const category = await prisma.category.create({ data: { nameAr: "قسم", slug: "report-category" } });
    const add = (id) =>
        prisma.product.create({ data: { id, sku: id, slug: id, nameAr: "اسم حالي", categoryId: category.id } });
    await add("report-a");
    await add("report-b");
    const line = (name, productId, data) => ["قسم", name, 10, { productId, ...data }];
    // Two lines and nine pieces in one order are still one order
    await deliver("2026-06-22T10:00:00Z", 30, [
        line("كبدة", "report-a", { quantity: 9, productNameEn: "Old liver" }), line("كبدة", "report-a"), line("محذوف", null),
    ]);
    await deliver("2026-06-23T10:00:00Z", 30, [
        line("كبدة إسكندراني", "report-a", { productNameEn: "Alexandrian liver" }), line("سجق", "report-b"), line("محذوف", null),
    ]);
    // Same name as a live product, but it can't be known that it is the same one
    await deliver("2026-06-24T10:00:00Z", 20, [line("محذوف", null), line("سجق", null)]);
    assert.deepEqual((await read("?date=2026-06-24")).products, [
        { id: null, nameAr: "محذوف", nameEn: null, orders: 3 },
        { id: "report-a", nameAr: "كبدة إسكندراني", nameEn: "Alexandrian liver", orders: 2 },
        { id: "report-b", nameAr: "سجق", nameEn: null, orders: 1 },
    ]);
});

inTest("completed orders with the same time go by number", async () => {
    for (const number of [3001, 3003, 3002]) await deliver("2026-06-24T10:00:00Z", 10, [], { number });
    assert.deepEqual((await read("?date=2026-06-24")).recentOrders.map(({ number }) => number), [3003, 3002]);
});

inTest("statuses, failure reasons and drivers", async () => {
    const add = (status, data) => addOrder(customer.id, { status, createdAt: new Date("2026-06-24T10:00:00Z"), ...data });
    const at = "2026-06-24T12:00:00Z";
    for (const status of ["PENDING", "PENDING", "IN_PROGRESS", "REJECTED", "CANCELLED"]) await add(status);
    // Created before the week
    await add("PENDING", { createdAt: new Date("2026-06-20T20:59:59Z") });
    // Given back: an assigned and a cancelled attempt aren't results
    await addAttempts(await add("OUT_FOR_DELIVERY"), [[driverB, "CANCELLED", at], [driverA, "ASSIGNED"]]);
    // Failed with one driver, then delivered by the other
    await addAttempts(await deliver(at, 100), [[driverA, "FAILED", at, "WRONG_ADDRESS"], [driverB, "DELIVERED", at]]);
    // Two failures: only the latest reason counts, and once
    await addAttempts(await add("FAILED_DELIVERY"), [[driverA, "FAILED", at, "WRONG_ADDRESS"], [driverA, "FAILED", at, "NO_ANSWER"]]);
    await addAttempts(await add("FAILED_DELIVERY"), [[driverB, "FAILED", at, "PHONE_OFF"]]);
    await addAttempts(await add("FAILED_DELIVERY"), [[driverB, "FAILED", at, null]]);
    // Ended after the week, so it isn't the driver's result here
    await addAttempts(await add("FAILED_DELIVERY"), [[driverB, "FAILED", "2026-06-28T12:00:00Z", "CUSTOMER_REFUSED"]]);
    await prisma.user.update({ where: { id: driverA.userId }, data: { archivedAt: new Date() } });

    const report = await read("?date=2026-06-24");
    assert.deepEqual(report.statuses.map(({ status, orders }) => [status, orders]), [
        ["DELIVERED", 1], ["OUT_FOR_DELIVERY", 1], ["IN_PROGRESS", 1], ["PENDING", 2], ["FAILED_DELIVERY", 4],
    ]);
    assert.deepEqual(report.failures.map(({ reason, orders }) => [reason, orders]), [
        ["NO_ANSWER", 1], ["WRONG_ADDRESS", 0], ["OTHER", 2], ["NOT_RECORDED", 1],
    ]);
    assert.deepEqual(report.drivers, {
        total: 2,
        list: [
            { id: driverB.userId, number: driverB.number, name: "محمود علي", completed: 1, failed: 2 },
            { id: driverA.userId, number: driverA.number, name: "كريم حسن", completed: 0, failed: 3 },
        ],
    });
    assert.equal(report.sales.week, "100.00");
});

inTest("a long list of drivers says how many are left out", async () => {
    for (let i = 0; i < 11; i++) {
        const driver = await addDriver(`Driver ${i}`);
        await addAttempts(await deliver("2026-06-24T10:00:00Z", 1), [[driver, "DELIVERED", "2026-06-24T10:00:00Z"]]);
    }
    const { drivers } = await read("?date=2026-06-24");
    assert.deepEqual([drivers.total, drivers.list.length], [11, 10]);
});

inTest("drivers are ranked by completed, then failed, then number, and the file has them all", async () => {
    // [name, completed, failed], a later driver gets a higher number
    const people = [
        ["Omar", 4, 20], ["Sara", 5, 0], ["كريم حسن", 4, 1], ["كريم حسن", 3, 2], ['Ali, "Abu"\nHassan', 3, 2], ["=1+1", 2, 0],
        ["Mona", 2, 1], ["Zed", 1, 1], ["Tie A", 1, 2], ["Tie B", 1, 2], ["Tie C", 1, 2], ["Only failed", 0, 3],
    ];
    const drivers = [];
    for (const [name] of people) drivers.push(await addDriver(name));
    const order = await addOrder(customer.id, { status: "FAILED_DELIVERY" });
    // Saved backwards, so the right order can't come from the order of the rows
    await addAttempts(order, people.flatMap(([, completed, failed], i) => [
        ...Array(completed).fill([drivers[i], "DELIVERED", "2026-06-24T10:00:00Z"]),
        ...Array(failed).fill([drivers[i], "FAILED", "2026-06-24T10:00:00Z"]),
    ]).reverse());
    // A driver who left still did the work
    await prisma.user.update({ where: { id: drivers[10].userId }, data: { archivedAt: new Date() } });

    // Omar has 24 attempts and still comes after Sara's 5. Tie B is tenth and Tie C eleventh, by number only
    const ranking = [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
        const [name, completed, failed] = people[i];
        return { id: drivers[i].userId, number: drivers[i].number, name, completed, failed };
    });
    const query = "?date=2026-06-24&period=week";
    assert.deepEqual((await read(query)).drivers, { total: 12, list: ranking.slice(0, 10) });

    for (const [locale, no, completedText, failedText] of [
        ["en", "no.", "Attempts - Completed", "Attempts - Failed"],
        ["ar", "رقم", "عدد المحاولات - مكتمل", "عدد المحاولات - تعذر"],
    ]) {
        const rows = await readDriverRows(query, locale);
        assert.equal(rows.length, 24);
        assert.deepEqual(rows, ranking.flatMap(({ name, number, completed, failed }) => {
            const label = `${name === "=1+1" ? "'" : ""}${name} (${no} ${number})`;
            return [[label, completedText, `${completed}`], [label, failedText, `${failed}`]];
        }));
    }

    // Nobody can ask the normal route for the whole list, an unknown value is ignored
    for (const extra of ["allDrivers=true", "limit=100", "export=1"]) {
        const { drivers: limited } = await read(`${query}&${extra}`);
        assert.deepEqual([limited.total, limited.list.length], [12, 10], extra);
    }
});

inTest("one, ten and eleven drivers", async () => {
    const order = await addOrder(customer.id, { status: "OUT_FOR_DELIVERY" });
    const query = "?date=2026-06-24&period=day";
    for (let count = 1; count <= 11; count++) {
        const driver = await addDriver(`Driver ${count}`);
        await prisma.deliveryAttempt.create({
            data: {
                orderId: order.id, driverId: driver.userId, attemptNumber: count, status: "DELIVERED",
                completedAt: new Date("2026-06-24T10:00:00Z"), assignedById: admin.id,
            },
        });
        if (![1, 10, 11].includes(count)) continue;
        const { drivers } = await read(query);
        assert.deepEqual([drivers.total, drivers.list.length], [count, Math.min(count, 10)]);
        assert.equal((await readDriverRows(query, "en")).length, count * 2);
    }
});

inTest("only attempts that ended in the period count for a driver", async () => {
    const add = async (attempts) => addAttempts(await addOrder(customer.id, { status: "FAILED_DELIVERY" }), attempts);
    const query = "?date=2026-06-24&period=week";
    // The Cairo week of 21 to 27 June is 20 June 21:00 to 27 June 21:00 in UTC
    await add([[driverA, "DELIVERED", "2026-06-20T20:59:59.999Z"], [driverB, "FAILED", "2026-06-27T21:00:00Z"]]);
    assert.deepEqual((await read(query)).drivers, { total: 0, list: [] });
    assert.deepEqual(await readDriverRows(query, "en"), [["", "", messages.en.Admin.Reports.empty]]);

    // No end time, still out, or taken back: not a result
    await add([[driverA, "DELIVERED"], [driverA, "FAILED"], [driverA, "CANCELLED", "2026-06-24T10:00:00Z"], [driverA, "ASSIGNED"]]);
    assert.equal((await read(query)).drivers.total, 0);

    // A failed twice at the edges of the week, then B got the order and delivered it
    await add([
        [driverA, "FAILED", "2026-06-20T21:00:00Z"], [driverA, "FAILED", "2026-06-27T20:59:59.999Z"],
        [driverB, "DELIVERED", "2026-06-27T20:59:59.999Z"],
    ]);
    const { drivers } = await read(query);
    assert.deepEqual(drivers.list.map(({ id, completed, failed }) => [id, completed, failed]), [
        [driverB.userId, 1, 0], [driverA.userId, 0, 2],
    ]);
    assert.deepEqual((await readDriverRows(query, "en")).map(([, , value]) => value), ["1", "0", "0", "2"]);
});

inTest("no private data leaves in the answer or in the file", async () => {
    const order = await deliver("2026-06-24T10:00:00Z", 100, [["مشويات", "كفتة", 100, { customerNotes: "secret note" }]], {
        customerName: "Private Customer",
        customerPhone: "01055555555",
        deliveryAddress: { create: { formattedAddress: "secret street", latitude: 5, longitude: 5 } },
    });
    await addAttempts(order, [[driverB, "DELIVERED", "2026-06-24T10:00:00Z"]]);
    const texts = [
        JSON.stringify(await read("?date=2026-06-24")),
        (await exportReport("?date=2026-06-24", { headers: admin.cookie })).text,
    ];
    for (const text of texts) {
        for (const secret of ["Private Customer", "01055555555", "secret", "@example.com", customer.id, order.id]) {
            assert.ok(!text.includes(secret), secret);
        }
    }
});

inTest("the file has the same numbers as the report", async () => {
    const order = await deliver("2026-06-24T11:30:00Z", 100, [["مشويات", "=1+1", 60], ["قسم, \"جديد\"\nآخر", "عصير", 40]], { number: 4001 });
    await addAttempts(order, [[driverB, "DELIVERED", "2026-06-24T11:30:00Z"]]);
    const { status, headers, text } = await exportReport("?date=2026-06-24&period=week&locale=en", { headers: admin.bearer });
    assert.equal(status, 200);
    assert.equal(headers.get("content-type"), "text/csv; charset=utf-8");
    assert.equal(headers.get("content-disposition"), 'attachment; filename="sales-report-week-2026-06-21-to-2026-06-27.csv"');
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.ok(text.startsWith("\uFEFF"));

    // The tests' translations return the message's key
    const lines = text.slice(1).split("\r\n");
    assert.equal(lines.pop(), "");
    for (const line of [
        '"csv.section","csv.item","csv.measure","csv.value"',
        '"title","csv.from","periods.week","2026-06-21"',
        '"title","csv.to","periods.week","2026-06-27"',
        '"csv.sales","periods.day (2026-06-24 / 2026-06-24)","csv.amount (EGP)","100.00"',
        '"csv.sales","periods.month (2026-06-01 / 2026-06-30)","csv.amount (EGP)","100.00"',
        '"csv.sales","periods.day (2026-06-24 / 2026-06-24)","csv.discounts (EGP)","0.00"',
        '"categories.title","مشويات","csv.amountBeforeDiscounts (EGP)","60.00"',
        '"categories.title","قسم, ""جديد""\nآخر","csv.amountBeforeDiscounts (EGP)","40.00"',
        '"products.title","\'=1+1","csv.orders","1"',
        // 11:30 UTC is 14:30 in Cairo
        '"recent.title","#4001","csv.deliveredAt","2026-06-24 14:30"',
        '"recent.title","#4001","csv.totalWithDelivery (EGP)","115.00"',
        '"statuses.title","DELIVERED","csv.orders","1"',
        '"failures.title","failures.NO_ANSWER","csv.orders","0"',
        '"drivers.title","drivers.name","csv.attempts - drivers.completed","1"',
    ]) assert.ok(lines.includes(line), line);

    await clearOrders();
    const missing = (await exportReport("?date=2026-06-24", { headers: admin.cookie })).text;
    assert.ok(missing.includes('"csv.sales","periods.day (2026-06-24 / 2026-06-24)","csv.amount (EGP)","notAvailable"'));
    assert.ok(missing.includes('"drivers.title","","","notAvailable"') && !missing.includes('"0.00"'));
});

test("a cell can't run as a formula or break the file", () => {
    for (const value of ["=1", "+1", "-1", "@SUM(A1)", "\t=1", " =1", "\r=1", "＝1", "＠x", "\n+1"]) {
        assert.equal(toCsv([[value]]), `\uFEFF"'${value}"\r\n`);
    }
    assert.equal(toCsv([["عربي", 'a"b', "1,5", "2026-06-24", "#12", "a=b"]]), '\uFEFF"عربي","a""b","1,5","2026-06-24","#12","a=b"\r\n');
});

test("a database failure gives a safe error", async (t) => {
    t.mock.method(console, "error", () => {});
    for (const call of [adminReport, exportReport]) {
        await prisma.$executeRaw`ALTER TABLE "OrderItem" RENAME TO "Broken"`;
        const result = await call("", { headers: admin.cookie });
        await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "OrderItem"`;
        assert.equal(result.status, 500);
        assert.deepEqual(result.data ?? JSON.parse(result.text), { error: "Something went wrong" });
        assert.equal(result.headers.get("cache-control"), "private, no-store");
    }
});
