import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addOrder, adminReport, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { getAdminOverview } = await load("shared/_services/admin-report.service.ts");
const { getDays, getPreviousRange } = await load("shared/_utils/admin-report.utils.ts");

const cairo = { timeZone: "Africa/Cairo", currency: "EGP" };
// Long after every day below, so the periods are over unless a test says otherwise
const later = new Date("2026-12-01T12:00:00Z");
let admin, customer, driver;

before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp({ name: "Private Customer" });
    const { id } = await signUp({ role: "driver" });
    driver = await prisma.driverProfile.create({ data: { userId: id } });
});
after(() => stop(prisma));

const read = (date, period, now = later) => getAdminOverview({ date, period }, cairo, now);
const add = (status, createdAt, data) => addOrder(customer.id, { status, createdAt: new Date(createdAt), ...data });
const deliver = (deliveredAt, subtotal, data) =>
    add("DELIVERED", deliveredAt, { deliveredAt: new Date(deliveredAt), subtotal, deliveryFee: 15, total: subtotal + 15, ...data });
const inTest = (name, run) =>
    test(name, async () => {
        await prisma.deliveryAttempt.deleteMany();
        await prisma.orderItemExtra.deleteMany();
        await prisma.orderItem.deleteMany();
        await prisma.orderAddress.deleteMany();
        await prisma.order.deleteMany();
        await run();
    });

test("the period before ends where the chosen one starts", () => {
    const get = (date, period) => getPreviousRange({ date, period });
    assert.deepEqual(get("2026-03-01", "day"), { from: "2026-02-28", to: "2026-02-28" });
    assert.deepEqual(get("2026-06-24", "week"), { from: "2026-06-14", to: "2026-06-20" });
    assert.deepEqual(get("2026-03-31", "month"), { from: "2026-02-01", to: "2026-02-28" });
    assert.deepEqual(get("2027-01-01", "month"), { from: "2026-12-01", to: "2026-12-31" });
    assert.equal(getDays({ from: "2024-02-01", to: "2024-02-29" }).length, 29);
});

inTest("the average has the same orders as the sales, without delivery fees", async () => {
    await deliver("2026-06-01T10:00:00Z", 50);
    await deliver("2026-06-16T10:00:00Z", 40);
    await deliver("2026-06-22T10:00:00Z", 100);
    await deliver("2026-06-24T10:00:00Z", 50);
    await deliver("2026-06-24T11:00:00Z", 50.01);
    // None of these is a sale with a date
    await deliver("2026-06-24T10:00:00Z", 999, { deliveredAt: null });
    await add("CANCELLED", "2026-06-24T10:00:00Z", { subtotal: 999 });

    const week = await read("2026-06-24", "week");
    assert.deepEqual(week.delivered, { sales: "200.01", orders: 3, average: "66.67" });
    assert.deepEqual(week.previousDelivered, { sales: "40.00", orders: 1, average: "40.00" });
    assert.equal(week.report.undatedOrders, 1);
});

inTest("sales, the average and the days are after coupons", async () => {
    const coupon = await prisma.coupon.create({ data: { code: "OVERVIEW", type: "FIXED", value: 20, startsOn: new Date("2026-06-01"), endsOn: new Date("2026-06-30") } });
    await deliver("2026-06-22T10:00:00Z", 100, { couponId: coupon.id, couponCode: coupon.code, discount: 20, total: 95 });
    await deliver("2026-06-24T10:00:00Z", 50);
    const week = await read("2026-06-24", "week");
    assert.deepEqual(week.delivered, { sales: "130.00", orders: 2, average: "65.00" });
    assert.equal(week.days.find(({ date }) => date === "2026-06-22").sales, "80.00");
    assert.equal(week.report.discounts.week, "20.00");
});

inTest("a real zero, nothing to divide by and no records are three different things", async () => {
    const empty = await read("2026-06-24", "week");
    assert.equal(empty.report.sales, null);
    assert.deepEqual([empty.delivered.average, empty.previousDelivered, empty.previousIncoming], [null, null, null]);

    await deliver("2026-05-01T10:00:00Z", 80);
    const zero = await read("2026-06-24", "week");
    assert.deepEqual(zero.delivered, { sales: "0.00", orders: 0, average: null });
    assert.deepEqual(zero.previousDelivered, { sales: "0.00", orders: 0, average: null });
    assert.equal(zero.previousIncoming, 0);

    // The first record is some hours into May, so May isn't a whole month
    assert.equal((await read("2026-06-24", "month")).previousDelivered, null);
});

inTest("a week that isn't over is compared with the same part of the week before", async () => {
    await deliver("2026-06-01T10:00:00Z", 1);
    // Wednesday 15:00 in Cairo
    const now = new Date("2026-06-24T12:00:00Z");
    await deliver("2026-06-17T11:59:59Z", 10);
    await deliver("2026-06-17T12:00:00Z", 100);
    await deliver("2026-06-24T11:00:00Z", 7);

    const soFar = await read("2026-06-24", "week", now);
    assert.equal(soFar.previousDelivered.sales, "10.00");
    assert.equal(soFar.previousIncoming, 1);
    // The figure itself is the report's, never cut
    assert.equal(soFar.delivered.sales, "7.00");
    // An older day of the same week is in the same unfinished week
    assert.equal((await read("2026-06-22", "week", now)).previousDelivered.sales, "10.00");
    assert.equal((await read("2026-06-24", "day", now)).previousDelivered.sales, "0.00");
    assert.equal((await read("2026-06-24", "week")).previousDelivered.sales, "110.00");
});

inTest("a longer month never reaches past the end of the shorter one before it", async () => {
    await deliver("2026-01-01T10:00:00Z", 1);
    await deliver("2026-02-28T20:00:00Z", 20);
    await deliver("2026-03-01T10:00:00Z", 300);
    const march = await read("2026-03-31", "month", new Date("2026-03-31T10:00:00Z"));
    assert.equal(march.previousDelivered.sales, "20.00");
    assert.equal(march.delivered.sales, "300.00");
});

inTest("the same time on the clock counts, also when the clock changed in between", async () => {
    await deliver("2026-04-01T10:00:00Z", 1);
    // Cairo moved from UTC+2 to UTC+3 on 24 April 2026, so 12:00 was 10:00Z on the 23rd and 09:00Z on the 24th
    await deliver("2026-04-23T09:59:59Z", 10);
    await deliver("2026-04-23T10:00:00Z", 100);
    const day = await read("2026-04-24", "day", new Date("2026-04-24T09:00:00Z"));
    assert.equal(day.previousDelivered.sales, "10.00");
});

inTest("incoming orders have every status by creation time", async () => {
    for (const status of ["PENDING", "PENDING", "IN_PROGRESS", "OUT_FOR_DELIVERY", "FAILED_DELIVERY", "REJECTED", "CANCELLED"]) {
        await add(status, "2026-06-24T10:00:00Z");
    }
    // Created last week and delivered in this one
    await deliver("2026-06-24T10:00:00Z", 100, { createdAt: new Date("2026-06-18T10:00:00Z") });
    await add("CANCELLED", "2026-06-01T10:00:00Z");

    const { incoming, previousIncoming, delivered, report } = await read("2026-06-24", "week");
    assert.deepEqual(incoming.map(({ status, orders }) => [status, orders]), [
        ["PENDING", 2], ["IN_PROGRESS", 1], ["OUT_FOR_DELIVERY", 1], ["DELIVERED", 0],
        ["FAILED_DELIVERY", 1], ["REJECTED", 1], ["CANCELLED", 1],
    ]);
    assert.equal(previousIncoming, 1);
    assert.equal(delivered.orders, 1);
    // The report's five statuses have the same numbers
    for (const { status, orders } of report.statuses) {
        assert.equal(incoming.find((row) => row.status === status).orders, orders, status);
    }
});

inTest("a failure and then a delivery are one sale and two attempts", async () => {
    const order = await deliver("2026-06-24T10:00:00Z", 100);
    for (const [index, status] of ["FAILED", "DELIVERED"].entries()) {
        await prisma.deliveryAttempt.create({
            data: {
                orderId: order.id, driverId: driver.userId, assignedById: admin.id, attemptNumber: index + 1, status,
                completedAt: new Date("2026-06-24T10:00:00Z"),
            },
        });
    }
    const { delivered, days, report } = await read("2026-06-24", "day");
    assert.deepEqual(delivered, { sales: "100.00", orders: 1, average: "100.00" });
    assert.equal(days.reduce((sum, { orders }) => sum + orders, 0), 1);
    assert.deepEqual(report.drivers.list.map(({ completed, failed }) => [completed, failed]), [[1, 1]]);
});

inTest("the chart, the cards and the report agree, and days end at the restaurant's midnight", async () => {
    // 20:59 UTC is still the 24th in Cairo, 21:00 is the 25th
    await deliver("2026-06-24T20:59:59Z", 10.5);
    await deliver("2026-06-24T21:00:00Z", 20.25);
    await deliver("2026-06-02T10:00:00Z", 5);

    for (const period of ["week", "month"]) {
        const { days, delivered, report } = await read("2026-06-24", period);
        assert.equal(delivered.sales, report.sales[period]);
        assert.equal(days.reduce((sum, { sales }) => sum + Number(sales), 0).toFixed(2), delivered.sales);
        assert.equal(days.reduce((sum, { orders }) => sum + orders, 0), delivered.orders);
        assert.deepEqual(days.find(({ date }) => date === "2026-06-24"), { date: "2026-06-24", sales: "10.50", orders: 1 });
        assert.deepEqual(days.find(({ date }) => date === "2026-06-26"), { date: "2026-06-26", sales: "0.00", orders: 0 });
    }
    // One day alone shows its week
    const day = await read("2026-06-24", "day");
    assert.deepEqual([day.days.length, day.days[0].date, day.delivered.sales], [7, "2026-06-21", "10.50"]);
});

inTest("the reports API answers with the same fields as before", async () => {
    const { status, data } = await adminReport("?date=2026-06-24", { headers: admin.cookie });
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(data.data).sort(), [
        "categories", "currency", "date", "discounts", "drivers", "failures", "generatedAt", "period", "products",
        "ranges", "recentOrders", "sales", "statuses", "timeZone", "undatedOrders",
    ]);
});
inTest("hourly volume and recent orders use Cairo dates independently of pending work", async () => {
    const { getHourlyOrders, getOverviewOrders } = await load("shared/_services/admin-overview-operations.service.ts");
    await add("PENDING", "2026-01-01T21:59:59Z");
    const first = await add("IN_PROGRESS", "2026-01-01T22:00:00Z");
    await add("CANCELLED", "2026-01-02T22:00:00Z");
    const hours = await getHourlyOrders("2026-01-02", cairo.timeZone);
    assert.equal(hours.length, 24);
    assert.equal(hours[0], 1);
    assert.equal(hours.reduce((sum, count) => sum + count, 0), 1);
    const page = await getOverviewOrders({ from: "2026-01-02", to: "2026-01-02" }, cairo.timeZone);
    assert.deepEqual(page.recent.map(row => row.id), [first.id]);
});
