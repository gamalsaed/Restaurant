import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addOrder, adminOrders, prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

let admin, customer, driverA, driverB;
const orders = {};

const list = async (query = "") => {
    const { status, data } = await adminOrders(query, { headers: admin.cookie });
    assert.equal(status, 200, query);
    return data;
};
const numbers = async (query) => (await list(query)).data.map(({ number }) => number);
const find = (params) => numbers(`?${new URLSearchParams({ sortBy: "number", sort: "asc", limit: 100, ...params })}`);
const only = (...names) => names.map((name) => orders[name].number).sort((a, b) => a - b);

async function addDriver(name) {
    const { id } = await signUp({ role: "driver", name });
    return prisma.driverProfile.create({ data: { userId: id } });
}

// Each attempt is [driver, status], from the oldest
async function add(name, data, attempts = []) {
    orders[name] = await addOrder(customer.id, data);
    // Saved from the newest, so the row order can't give the right answer by luck
    for (const [i, [driver, status]] of [...attempts.entries()].reverse()) {
        await prisma.deliveryAttempt.create({
            data: { orderId: orders[name].id, driverId: driver.userId, attemptNumber: i + 1, status, assignedById: admin.id },
        });
    }
}

before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp();
    driverA = await addDriver("كريم حسن");
    driverB = await addDriver("Driver B");
    const day = (value) => ({ createdAt: new Date(value) });

    await add("arabic", {
        ...day("2026-01-10T10:00:00Z"),
        number: 1042,
        customerName: "نور أحمد",
        customerPhone: "01012345678",
        total: "164",
        status: "OUT_FOR_DELIVERY",
        deliveryAddress: { create: { formattedAddress: "المعادي، شارع 9", latitude: 5, longitude: 5 } },
    }, [[driverA, "ASSIGNED"]]);
    await add("reassigned", { ...day("2026-01-11T10:00:00Z"), customerName: "Ahmed Ali", status: "OUT_FOR_DELIVERY" },
        [[driverA, "FAILED"], [driverB, "ASSIGNED"]]);
    await add("cancelled", { ...day("2026-01-12T10:00:00Z"), status: "IN_PROGRESS" }, [[driverB, "CANCELLED"]]);
    await add("cancelledLater", { ...day("2026-01-12T10:00:00Z"), status: "IN_PROGRESS" },
        [[driverA, "FAILED"], [driverB, "CANCELLED"]]);
    await add("backAgain", { ...day("2026-01-12T10:00:00Z"), status: "DELIVERED" },
        [[driverB, "CANCELLED"], [driverB, "DELIVERED"]]);
    await add("failed", { ...day("2026-01-13T10:00:00Z"), status: "FAILED_DELIVERY" }, [[driverA, "FAILED"]]);
    await add("waiting", { ...day("2026-01-14T10:00:00Z"), customerPhone: "01099991042", customerName: "50%_a\\b", total: "9.5" });
});
after(() => stop(prisma));

test("only an active admin gets in", async () => {
    const refused = async (user, status) => {
        for (const headers of user ? [user.cookie, user.bearer] : [{}, { authorization: "Bearer made-up" }]) {
            // Access is checked before the query, so a bad one gives nothing away
            for (const query of ["", "?page=0"]) {
                const result = await adminOrders(query, { headers });
                assert.equal(result.status, status);
                assert.equal(result.headers.get("cache-control"), "private, no-store");
                assert.deepEqual(Object.keys(result.data), ["error"]);
            }
        }
    };
    await refused(null, 401);
    const accounts = [
        {},
        { role: "driver" },
        { role: "admin", banned: true },
        { role: "admin", banned: true, banExpires: new Date(Date.now() + 3_600_000) },
        { role: "admin", archivedAt: new Date() },
    ];
    for (const data of accounts) await refused(await signUp(data), 403);

    const banEnded = { role: "admin", banned: true, banExpires: new Date(Date.now() - 1000) };
    for (const data of [{ role: "admin" }, banEnded]) {
        const user = await signUp(data);
        for (const headers of [user.cookie, user.bearer]) {
            const result = await adminOrders("", { headers });
            assert.equal(result.status, 200);
            assert.equal(result.headers.get("cache-control"), "private, no-store");
        }
    }
});

test("a role or user id sent by the client is ignored", async () => {
    const query = `?role=admin&userId=${admin.id}`;
    assert.equal((await adminOrders(query, { headers: customer.bearer })).status, 403);
});

test("bad parameters give a 400 that names them", async () => {
    const bad = [
        "page=0", "page=-1", "page=abc", "page=1.5", "page=1e2", "page=", "page=2147483648", "page=99999999999999999999",
        "limit=0", "limit=101", "limit=abc", "status=INVALID", "status=pending", "sort=invalid", "sortBy=invalid",
        "sortBy=customerName", "date=2026-02-30", "date=2026-2-3", "date=0000-01-01", "date=today", "driverId=",
        "endDate=2026-01-12", "date=2026-01-12&endDate=2026-01-11", "date=2026-01-12&endDate=2026-02-30",
        "buyer=unknown", "driverId=%00", "search=%00", `search=${"a".repeat(101)}`,
    ];
    for (const query of bad) {
        const { status, data } = await adminOrders(`?${query}`, { headers: admin.cookie });
        assert.equal(status, 400, query);
        assert.equal(data.error, "Invalid data");
        assert.deepEqual(Object.keys(data.fields), [query.includes("endDate=") ? "endDate" : query.split("=")[0]]);
    }
    const tooFar = await adminOrders("?page=2147483647&limit=100", { headers: admin.cookie });
    assert.deepEqual([tooFar.status, Object.keys(tooFar.data.fields)], [400, ["page"]]);
});

test("the biggest allowed values reach the database without an error", async () => {
    assert.deepEqual((await list("?page=2147483647&limit=1")).data, []);
    assert.deepEqual(await find({ date: "9999-12-31" }), []);
    assert.deepEqual(await find({ date: "0001-01-01" }), []);
    for (const search of ["2147483647", "2147483648", "9".repeat(100)]) assert.deepEqual(await find({ search }), []);
});

test("an order has exactly the fields of the contract", async () => {
    const { data } = await list("?search=%231042");
    const { id: attemptId } = await prisma.deliveryAttempt.findFirstOrThrow({ where: { orderId: orders.arabic.id } });
    assert.deepEqual(data, [{
        id: orders.arabic.id,
        number: 1042,
        customerName: "نور أحمد",
        customerPhone: "01012345678",
        total: "164.00",
        paymentMethod: "CASH_ON_DELIVERY",
        paymentStatus: "UNPAID",
        deliveryAddress: "المعادي، شارع 9",
        driver: { id: driverA.userId, number: driverA.number, name: "كريم حسن" },
        // An older delivery, made without a trip
        activeDelivery: { attemptId, tripId: null, tripStatus: null },
        isAssignmentWithdrawn: false,
        status: "OUT_FOR_DELIVERY",
        createdAt: "2026-01-10T10:00:00.000Z",
    }]);

    const [waiting] = (await list("?search=01099991042")).data;
    assert.deepEqual([waiting.total, waiting.driver, waiting.deliveryAddress], ["9.50", null, null]);
    assert.deepEqual([waiting.activeDelivery, waiting.isAssignmentWithdrawn], [null, false]);

    // Only an order whose latest delivery was taken back counts as withdrawn
    const withdrawn = (await list("?driverId=unassigned")).data.filter((row) => row.isAssignmentWithdrawn);
    assert.deepEqual(withdrawn.map(({ id }) => id).sort(), [orders.cancelled.id, orders.cancelledLater.id].sort());
    assert.ok(withdrawn.every((row) => row.activeDelivery === null));
});

test("search finds order numbers, names and phones", async () => {
    // Also part of the phone of "waiting"
    assert.deepEqual(await find({ search: "1042" }), only("arabic", "waiting"));
    assert.deepEqual(await find({ search: "#1042" }), only("arabic"));
    assert.deepEqual(await find({ search: "104" }), only("waiting"));
    assert.deepEqual(await find({ search: "أحمد" }), only("arabic"));
    assert.deepEqual(await find({ search: "  aHMEd " }), only("reassigned"));
    assert.deepEqual(await find({ search: "01012345678" }), only("arabic"));
    assert.deepEqual(await find({ search: "0101234" }), only("arabic"));
    // The zero counts: this is not order 1042
    assert.deepEqual(await find({ search: "01042" }), []);
    assert.deepEqual(await find({ search: "   " }), await find({}));
});

test("special characters in a search are plain text", async () => {
    for (const search of ["50%", "%_a", "a\\b", "_"]) assert.deepEqual(await find({ search }), only("waiting"));
    assert.deepEqual(await find({ search: "' OR 1=1 --" }), []);
    assert.deepEqual(await find({ driverId: "' OR 1=1 --" }), []);
});

test("a changed customer name doesn't affect old orders", async () => {
    await prisma.user.update({ where: { id: customer.id }, data: { name: "Renamed" } });
    assert.deepEqual(await find({ search: "Renamed" }), []);
});

test("the driver filter follows the latest attempt", async () => {
    assert.deepEqual(await find({ driverId: driverA.userId }), only("arabic", "failed"));
    assert.deepEqual(await find({ driverId: driverB.userId }), only("reassigned", "backAgain"));
    assert.deepEqual(await find({ driverId: "unassigned" }), only("cancelled", "cancelledLater", "waiting"));
    assert.deepEqual(await find({ driverId: "nobody" }), []);
});

test("the driver filter always matches the driver that is shown", async () => {
    const { data: all } = await list("?limit=100");
    for (const driverId of [driverA.userId, driverB.userId, "unassigned"]) {
        const { data, pagination } = await list(`?limit=100&driverId=${driverId}`);
        const expected = all.filter(({ driver }) => (driver?.id ?? "unassigned") === driverId);
        assert.deepEqual(data, expected);
        assert.equal(pagination.total, expected.length);
    }
});

test("filters work alone and together", async () => {
    assert.deepEqual(await find({ status: "IN_PROGRESS" }), only("cancelled", "cancelledLater"));
    assert.deepEqual(await find({ status: "REJECTED" }), []);
    assert.deepEqual(await find({ date: "2026-01-12" }), only("cancelled", "cancelledLater", "backAgain"));
    assert.deepEqual(await find({ date: "2026-01-11", endDate: "2026-01-12" }),
        only("reassigned", "cancelled", "cancelledLater", "backAgain"));
    assert.deepEqual(await find({ date: "2026-01-11", endDate: "2026-01-12", status: "DELIVERED" }), only("backAgain"));
    const together = { date: "2026-01-12", status: "DELIVERED", driverId: driverB.userId, search: "test" };
    assert.deepEqual(await find(together), only("backAgain"));
    assert.deepEqual(await find({ ...together, search: "ahmed" }), []);
});

test("a day starts and ends at midnight at the restaurant, also when the clock changes", async () => {
    // Winter is UTC+2 and summer UTC+3. On 24 April 2026 the clock jumps from 00:00 to 01:00,
    // and 29 October 2026 has 25 hours
    const days = {
        "2026-02-10": ["2026-02-09T22:00:00.000Z", "2026-02-10T22:00:00.000Z"],
        "2026-07-10": ["2026-07-09T21:00:00.000Z", "2026-07-10T21:00:00.000Z"],
        "2026-04-24": ["2026-04-23T22:00:00.000Z", "2026-04-24T21:00:00.000Z"],
        "2026-10-29": ["2026-10-28T21:00:00.000Z", "2026-10-29T22:00:00.000Z"],
    };
    for (const [date, [start, end]] of Object.entries(days)) {
        const added = [];
        for (const time of [Date.parse(start) - 1, Date.parse(start), Date.parse(end) - 1, Date.parse(end)]) {
            added.push(await addOrder(customer.id, { createdAt: new Date(time) }));
        }
        assert.deepEqual(await find({ date }), [added[1].number, added[2].number], date);
        await prisma.order.deleteMany({ where: { id: { in: added.map(({ id }) => id) } } });
    }

    const order = await addOrder(customer.id, { createdAt: new Date("2026-02-09T22:30:00Z") });
    const settings = { nameAr: "Test", timezone: "UTC" };
    await prisma.restaurantSettings.create({ data: settings });
    assert.deepEqual(await find({ date: "2026-02-09" }), [order.number]);
    await prisma.restaurantSettings.deleteMany();
    assert.deepEqual(await find({ date: "2026-02-10" }), [order.number]);
    await prisma.order.delete({ where: { id: order.id } });
});

test("sorting works both ways and stays fixed when values are equal", async () => {
    const rows = Object.values(orders);
    const value = { createdAt: (o) => o.createdAt.getTime(), number: (o) => o.number, total: (o) => Number(o.total) };
    for (const [sortBy, get] of Object.entries(value)) {
        const asc = [...rows].sort((a, b) => get(a) - get(b) || a.number - b.number).map(({ number }) => number);
        assert.deepEqual(await numbers(`?sortBy=${sortBy}&sort=asc`), asc);
        assert.deepEqual(await numbers(`?sortBy=${sortBy}`), asc.toReversed());

        const pages = [];
        for (let page = 1; page <= 4; page++) pages.push(...(await numbers(`?sortBy=${sortBy}&limit=2&page=${page}`)));
        assert.deepEqual(pages, asc.toReversed());
    }
    assert.deepEqual(await numbers(""), await numbers("?sortBy=createdAt&sort=desc"));
});

test("pagination describes the filtered orders", async () => {
    const page = async (query) => {
        const { data, pagination } = await list(query);
        return [data.length, pagination];
    };
    const info = (number, limit, total, totalPages, hasNextPage, hasPreviousPage) =>
        ({ page: number, limit, total, totalPages, hasNextPage, hasPreviousPage });

    assert.deepEqual(await page(""), [7, info(1, 10, 7, 1, false, false)]);
    assert.deepEqual(await page("?limit=3"), [3, info(1, 3, 7, 3, true, false)]);
    assert.deepEqual(await page("?limit=3&page=3"), [1, info(3, 3, 7, 3, false, true)]);
    assert.deepEqual(await page("?limit=3&page=9"), [0, info(9, 3, 7, 3, false, true)]);
    assert.deepEqual(await page("?limit=1&status=IN_PROGRESS"), [1, info(1, 1, 2, 2, true, false)]);
    assert.deepEqual(await page("?search=nothing"), [0, info(1, 10, 0, 0, false, false)]);
    assert.deepEqual(await page("?search=nothing&page=5"), [0, info(5, 10, 0, 0, false, false)]);
});

test("a database failure gives a plain 500", async (t) => {
    t.mock.method(console, "error", () => {});
    await prisma.$executeRaw`ALTER TABLE "OrderAddress" RENAME TO "Broken"`;
    const { status, data, headers } = await adminOrders("", { headers: admin.cookie });
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "OrderAddress"`;
    assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
    assert.equal(headers.get("cache-control"), "private, no-store");
});
