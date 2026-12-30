import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { stop } from "./setup.mjs";
import {
    addAddress, addOrder, addZone, adminOrderDetails, adminOrders, notifications, orderAction, placeOrder, prisma, signUp,
} from "./helpers.mjs";
import { seedMenu } from "./fixtures.mjs";

const phoneNumber = "01012345678";
const settings = { nameAr: "البيضا", isOpen: true, minimumOrderAmount: 0, notifyNewOrders: true };
let customer, admin, addressId, zone, menu;

before(async () => {
    menu = await seedMenu();
    zone = await addZone(0, 10, 20);
    customer = await signUp({ phoneNumber, name: "Nour Ahmed" });
    admin = await signUp({ role: "admin", name: "Maryam" });
    addressId = await addAddress(customer);
});
beforeEach(() => setRestaurant());
after(() => stop(prisma));

const setRestaurant = (data = {}) =>
    prisma.restaurantSettings.upsert({ where: { id: "restaurant" }, create: { ...settings, ...data }, update: { ...settings, ...data } });

const cartItem = (changes) => ({
    productSlug: "hawawshi", variantId: menu.hawawshi.spicy, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1, ...changes,
});
const order = (changes) => ({ submissionKey: randomUUID(), addressId, buildingNumber: "12", items: [cartItem()], ...changes });
const place = (body = order(), headers = customer.cookie) => placeOrder({ headers, body });

const tables = ["order", "orderAddress", "orderItem", "orderItemExtra", "orderEvent", "notification", "deliveryAttempt", "address"];
const snapshot = async () =>
    JSON.stringify(await Promise.all(tables.map(async (table) => (await prisma[table].findMany()).map((row) => JSON.stringify(row)).sort())));

const assertPrivate = ({ headers }) => assert.equal(headers.get("cache-control"), "private, no-store");
async function assertRefused(request, status, data) {
    const old = await snapshot();
    const result = await request();
    assert.deepEqual([result.status, result.data], [status, data]);
    assertPrivate(result);
    assert.equal(await snapshot(), old);
}
async function assertPlaced(request) {
    const result = await request;
    assert.equal(result.status, 201, JSON.stringify(result.data));
    assertPrivate(result);
    return result.data.data;
}
const readOrder = (id) =>
    prisma.order.findUnique({
        where: { id },
        include: {
            deliveryAddress: true,
            items: { orderBy: { id: "asc" }, include: { extras: { orderBy: { id: "asc" } } } },
            events: { include: { notifications: true } },
            attempts: true,
        },
    });

const unauthorized = [401, { error: "Unauthorized" }];
const forbidden = [403, { error: "Forbidden" }];
const invalid = [400, { error: "Invalid data" }];

test("an order is saved with its prices, address, items, extras, event and notification", async () => {
    const body = order({
        floor: "3", landmark: " Near the supermarket ", deliveryNotes: "Call me",
        items: [
            cartItem({ extraSlugs: ["extra-tahini", "extra-cheese"], customerNotes: "No onions", quantity: 2 }),
            cartItem({ productSlug: "lamb-chops-kilo", variantId: null, weightGrams: 250, extraSlugs: ["extra-bread"], quantity: 2 }),
            cartItem({ productSlug: "hummus", variantId: null }),
            cartItem({ productSlug: "burger", variantId: menu.burger.double }),
        ],
    });
    const start = Date.now();
    const data = await assertPlaced(place(body));

    // 2 x (60 + 5 + 15), 2 x (155 + 5), 40, and 140 less 10%
    const saved = await readOrder(data.id);
    assert.deepEqual(data, {
        id: saved.id, number: saved.number, status: "PENDING", paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "UNPAID",
        subtotal: "646.00", deliveryFee: "20.00", total: "666.00", createdAt: saved.createdAt.toISOString(), replayed: false,
    });
    assert.ok(Math.abs(saved.createdAt.getTime() - start) < 10_000);

    const plain = JSON.parse(JSON.stringify(saved));
    assert.deepEqual(
        [plain.customerId, plain.customerName, plain.customerPhone, plain.submissionKey, plain.deliveredAt, plain.attempts],
        [customer.id, "Nour Ahmed", phoneNumber, body.submissionKey, null, []],
    );
    assert.deepEqual(plain.deliveryAddress, {
        orderId: saved.id, formattedAddress: "12 Test Street", latitude: "5", longitude: "5", buildingNumber: "12", floor: "3",
        apartment: null, landmark: "Near the supermarket", deliveryNotes: "Call me", zoneName: "Test",
    });

    const { id: itemId, extras, ...item } = plain.items[0];
    assert.deepEqual(item, {
        orderId: saved.id, productId: menu.hawawshi.id, variantId: menu.hawawshi.spicy, productNameAr: "حواوشي", productNameEn: "Hawawshi",
        categoryNameAr: "الحواوشي", variantNameAr: "حار", variantNameEn: "Spicy", quantity: 2, weightGrams: null,
        unitPrice: "60", lineTotal: "160", customerNotes: "No onions",
    });
    assert.deepEqual(
        extras.map(({ id, ...extra }) => (assert.ok(id), extra)).sort((a, b) => a.unitPrice - b.unitPrice),
        [
            { orderItemId: itemId, extraProductId: menu.tahini.id, nameAr: "طحينة", nameEn: "Tahini", quantityPerItem: 1, unitPrice: "5" },
            { orderItemId: itemId, extraProductId: menu.cheese.id, nameAr: "جبنة", nameEn: "Cheese", quantityPerItem: 1, unitPrice: "15" },
        ],
    );
    assert.deepEqual(
        plain.items.slice(1).map(({ productNameEn, unitPrice, weightGrams, quantity, lineTotal, extras }) => [productNameEn, unitPrice, weightGrams, quantity, lineTotal, extras.length]),
        [["Lamb chops by the kilo", "620", 250, 2, "320", 1], ["Hummus", "40", null, 1, "40", 0], ["Beef burger", "126", null, 1, "126", 0]],
    );
    assert.deepEqual(
        plain.items.slice(1).map(({ productId, variantId, extras }) => [productId, variantId, extras.map(({ extraProductId }) => extraProductId)]),
        [[menu.lamb.id, null, [menu.bread.id]], [menu.hummus.id, null, []], [menu.burger.id, menu.burger.double, []]],
    );

    assert.equal(plain.events.length, 1);
    const { id: eventId, notifications: sent, ...event } = plain.events[0];
    assert.deepEqual(event, {
        orderId: saved.id, actorId: customer.id, action: "CREATED", fromStatus: null, toStatus: "PENDING", reason: null, createdAt: plain.createdAt,
    });
    assert.deepEqual(sent.map(({ recipientId, type, readAt, eventId }) => [recipientId, type, readAt, eventId]), [[admin.id, "NEW_ORDER", null, eventId]]);
});

// ---------- Who can order ----------

test("the web cookie and the mobile token both work", async () => {
    await assertPlaced(place(order(), customer.cookie));
    await assertPlaced(place(order(), customer.bearer));
    // An app may keep cookies too, and it has no origin
    await assertPlaced(place(order(), { ...customer.bearer, cookie: customer.cookie.cookie }));
    const both = await signUp({ phoneNumber, role: "user,driver" });
    await assertPlaced(place(order({ addressId: await addAddress(both) }), both.cookie));
});

test("no session, a bad one or an ended one is refused", async () => {
    const { cookie } = customer.cookie;
    const origin = "http://localhost:3000";
    for (const headers of [
        {}, { origin }, { cookie: "better-auth.session_token=bad", origin }, { authorization: "Bearer bad" },
        { authorization: `Bearer ${customer.rawToken}` },
        // A bad token never falls back to a good cookie
        { authorization: "Bearer bad", cookie, origin }, { authorization: "Bearer", cookie, origin }, { authorization: "bearer x", cookie, origin },
    ]) {
        await assertRefused(() => place(order(), headers), ...unauthorized);
    }

    const other = await signUp({ phoneNumber });
    await prisma.session.updateMany({ where: { userId: other.id }, data: { expiresAt: new Date(0) } });
    await assertRefused(() => place(order(), other.cookie), ...unauthorized);
});

test("a cookie needs an origin we trust", async () => {
    const { cookie } = customer.cookie;
    for (const headers of [{ cookie }, { cookie, origin: "https://evil.example" }, { cookie, origin: "null" }]) {
        await assertRefused(() => place(order(), headers), ...forbidden);
    }
});

test("only active customers can order", async () => {
    for (const data of [{ role: "admin" }, { role: "driver" }, { role: "admin,driver" }, { role: "superuser" }, { role: null }, { banned: true }, { archivedAt: new Date() }]) {
        const other = await signUp({ phoneNumber });
        await prisma.user.update({ where: { id: other.id }, data });
        for (const headers of [other.cookie, other.bearer]) {
            const { status } = await place(order(), headers);
            // Better Auth can end a banned session by itself
            assert.ok(status === 403 || (data.banned && status === 401), JSON.stringify([data, status]));
        }
        assert.equal(await prisma.order.count({ where: { customerId: other.id } }), 0);
        // Or the next tests would count the admins
        await prisma.user.update({ where: { id: other.id }, data: { role: "user" } });
    }
});

test("sign-in is checked before the body", async () => {
    await assertRefused(() => placeOrder({ text: "{" }), ...unauthorized);
    await assertRefused(() => placeOrder({ headers: admin.cookie, body: { bad: true } }), ...forbidden);
});

// ---------- The request ----------

test("the submission key must be a UUID", async () => {
    for (const submissionKey of [undefined, null, "", "abc", 5, "550e8400-e29b-41d4-a716", ` ${randomUUID()}`]) {
        await assertRefused(() => place(order({ submissionKey })), 400, { error: "The submission key must be a UUID" });
    }
});

test("a bad body is refused", async () => {
    const headers = customer.cookie;
    const json = { ...headers, "content-type": "application/json" };
    await assertRefused(() => placeOrder({ headers: json, text: "{" }), ...invalid);
    await assertRefused(() => placeOrder({ headers: json, text: "[]" }), ...invalid);
    await assertRefused(() => placeOrder({ headers: json, text: "null" }), ...invalid);
    await assertRefused(() => placeOrder({ headers: { ...headers, "content-type": "text/plain" }, text: JSON.stringify(order()) }), 415, { error: "Only JSON is supported" });
    for (const field of ["customerId", "userId", "number", "status", "paymentStatus", "subtotal", "deliveryFee", "total", "discountPercent", "driverId", "zoneId", "latitude", "createdAt", "replayed"]) {
        await assertRefused(() => place(order({ [field]: 1 })), ...invalid);
    }
    await assertRefused(() => place(order({ items: [cartItem({ unitPrice: 1 })] })), ...invalid);
});

test("checkout problems keep their code and save nothing", async () => {
    const refused = (changes, status, data) => assertRefused(() => place(order(changes)), status, data);
    await refused({ items: [] }, 422, { error: "The cart is empty", code: "EMPTY_CART" });
    await refused({ items: [cartItem(), cartItem({ variantId: menu.burger.double })] }, 422, { error: "This choice doesn't belong to the product", code: "INVALID_VARIANT", itemIndex: 1 });

    const missing = [404, { error: "Address not found", code: "not-found" }];
    await refused({ addressId: "unknown" }, ...missing);
    const other = await signUp({ phoneNumber });
    await refused({ addressId: await addAddress(other) }, ...missing);

    const far = await prisma.address.create({ data: { customerId: customer.id, label: "x", formattedAddress: "x", latitude: 50, longitude: 50 } });
    await refused({ addressId: far.id }, 422, { error: "This location is outside our delivery area", code: "outside" });
});

// ---------- The restaurant's settings ----------

test("a closed restaurant or one with no settings takes no orders", async () => {
    await setRestaurant({ isOpen: false });
    await assertRefused(() => place(), 422, { error: "The restaurant is closed now", code: "RESTAURANT_CLOSED" });

    await prisma.restaurantSettings.delete({ where: { id: "restaurant" } });
    await assertRefused(() => place(), 422, { error: "The restaurant is not set up to take orders yet", code: "RESTAURANT_NOT_CONFIGURED" });
    assert.equal(await prisma.restaurantSettings.count(), 0);
});

test("the minimum counts the food with its extras, never the delivery", async () => {
    const tooSmall = (minimumOrderAmount) => [422, { error: "The order is below the minimum amount", code: "MINIMUM_ORDER_NOT_REACHED", minimumOrderAmount }];
    // 60 for the food, 65 with the extra, 85 with delivery
    const body = () => order({ items: [cartItem({ extraSlugs: ["extra-tahini"] })] });

    await setRestaurant({ minimumOrderAmount: "65.01" });
    await assertRefused(() => place(body()), ...tooSmall("65.01"));
    await setRestaurant({ minimumOrderAmount: 80 });
    await assertRefused(() => place(body()), ...tooSmall("80.00"));
    await setRestaurant({ minimumOrderAmount: 65 });
    assert.equal((await assertPlaced(place(body()))).subtotal, "65.00");

    // The discounted price is what counts: 95 becomes 86
    await setRestaurant({ minimumOrderAmount: 87 });
    await assertRefused(() => place(order({ items: [cartItem({ productSlug: "burger", variantId: menu.burger.single })] })), ...tooSmall("87.00"));
});

// ---------- Notifications ----------

test("every active admin is told once, and nobody else", async () => {
    const past = new Date(Date.now() - 60_000);
    const future = new Date(Date.now() + 3_600_000);
    const told = [];
    for (const data of [{ role: "user,admin" }, { role: "admin,driver" }, { role: "user,admin,driver" }, { role: "admin", banned: true, banExpires: past }]) {
        told.push((await signUp(data)).id);
    }
    for (const data of [
        { role: "admin", banned: true }, { role: "admin", banned: true, banExpires: future }, { role: "admin", archivedAt: past },
        { role: "superadmin" }, { role: "user,not_admin" }, { role: "admins,user" }, { role: "driver" }, { role: null },
    ]) {
        await signUp(data);
    }
    const { id } = await assertPlaced(place());
    const sent = (await readOrder(id)).events[0].notifications;
    assert.deepEqual(sent.map(({ recipientId }) => recipientId).sort(), [admin.id, ...told].sort());
    assert.ok(sent.every(({ type }) => type === "NEW_ORDER"));
    await prisma.user.updateMany({ where: { id: { in: told } }, data: { role: "user" } });
});

test("with notifications off, or no admins, the order is still saved", async () => {
    await setRestaurant({ notifyNewOrders: false });
    const quiet = await readOrder((await assertPlaced(place())).id);
    assert.deepEqual([quiet.events.length, quiet.events[0].notifications], [1, []]);

    await setRestaurant();
    await prisma.user.update({ where: { id: admin.id }, data: { archivedAt: new Date() } });
    const alone = await readOrder((await assertPlaced(place())).id);
    assert.deepEqual([alone.events.length, alone.events[0].notifications], [1, []]);
    await prisma.user.update({ where: { id: admin.id }, data: { archivedAt: null } });
});

test("an admin who orders doesn't see the restaurant's notification in the customer feed", async () => {
    const both = await signUp({ phoneNumber, role: "user,admin" });
    const own = await assertPlaced(place(order({ addressId: await addAddress(both) }), both.cookie));
    assert.deepEqual((await readOrder(own.id)).events[0].notifications.map(({ recipientId }) => recipientId), [admin.id]);

    // They are told about other people's orders, but not in the customer feed
    const { id } = await assertPlaced(place());
    assert.ok((await readOrder(id)).events[0].notifications.some(({ recipientId }) => recipientId === both.id));
    for (const user of [both, customer]) {
        const { data } = await notifications("GET", "", { headers: user.cookie });
        assert.deepEqual([data.notifications, data.unreadCount], [[], 0]);
    }
    await prisma.user.update({ where: { id: both.id }, data: { role: "user" } });
});

// ---------- The same order sent again ----------

async function assertReplayed(first, body, changes = {}) {
    const old = await snapshot();
    const again = await place(body);
    assert.deepEqual([again.status, again.data], [200, { success: true, data: { ...first, ...changes, replayed: true } }]);
    assertPrivate(again);
    assert.equal(await snapshot(), old);
}

test("the same key gives the same order and saves nothing new", async () => {
    const body = order({ items: [cartItem({ extraSlugs: ["extra-tahini"] })] });
    const first = await assertPlaced(place(body));
    await assertReplayed(first, body);
    // The same UUID in capital letters
    await assertReplayed(first, { ...body, submissionKey: body.submissionKey.toUpperCase() });
    // The key is what counts. Another cart never changes the saved order
    await assertReplayed(first, { ...body, buildingNumber: "99", items: [cartItem({ quantity: 9 })] });
});

test("a retry finds its order after everything else changed", async () => {
    const body = order();
    const first = await assertPlaced(place(body));

    await setRestaurant({ isOpen: false, minimumOrderAmount: 5000 });
    await assertReplayed(first, body);
    await prisma.restaurantSettings.delete({ where: { id: "restaurant" } });
    await assertReplayed(first, body);
    await setRestaurant();

    const setSpicy = (data) => prisma.productVariant.update({ where: { id: menu.hawawshi.spicy }, data });
    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { deliveryFee: 45 } });
    try {
        await setSpicy({ price: 90 });
        assert.equal((await assertPlaced(place())).total, "135.00");
        await assertReplayed(first, body);
        await setSpicy({ isAvailable: false });
        await assertRefused(() => place(), 422, { error: "This choice is not available now", code: "VARIANT_UNAVAILABLE", itemIndex: 0 });
        await assertReplayed(first, body);
    } finally {
        await setSpicy({ price: 60, isAvailable: true });
        await prisma.deliveryZone.update({ where: { id: zone.id }, data: { deliveryFee: 20 } });
    }

    assert.equal((await orderAction("accept", first.id, { headers: admin.cookie })).status, 200);
    await assertReplayed(first, body, { status: "IN_PROGRESS" });
});

test("a key belongs to one customer", async () => {
    const other = await signUp({ phoneNumber });
    const body = order();
    const first = await assertPlaced(place(body));
    const second = await assertPlaced(place({ ...body, addressId: await addAddress(other) }, other.cookie));
    assert.notEqual(first.id, second.id);
    assert.equal((await readOrder(second.id)).customerId, other.id);
});

test("another key is another order, even with the same cart", async () => {
    const [first, second] = [await assertPlaced(place()), await assertPlaced(place())];
    assert.notEqual(first.id, second.id);
    assert.ok(second.number > first.number);
});

// This database runs one transaction at a time. Real parallel requests need a real PostgreSQL server
test("the same request sent several times at once makes one order", async () => {
    const body = order({ items: [cartItem({ extraSlugs: ["extra-tahini"] })] });
    const results = await Promise.all(Array.from({ length: 5 }, () => place(body)));
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 200, 200, 200, 201]);
    assert.equal(new Set(results.map(({ data }) => data.data.id)).size, 1);
    const saved = await readOrder(results[0].data.data.id);
    assert.deepEqual([saved.items.length, saved.items[0].extras.length, saved.events.length, saved.events[0].notifications.length], [1, 1, 1, 1]);
});

test("a duplicate of something else is an error, not a success", async (t) => {
    t.mock.method(console, "error", () => {});
    const { number } = await addOrder(customer.id);
    // The next order gets a number that is already taken
    await prisma.$executeRaw`SELECT setval(pg_get_serial_sequence('"Order"', 'number'), ${number}::bigint, false)`;
    await assertRefused(() => place(), 500, { error: "Something went wrong" });
    // The failed one used that number up, so the next one is free
    await assertPlaced(place());
});

// ---------- All or nothing ----------

test("a failure at any step leaves nothing behind", async (t) => {
    t.mock.method(console, "error", () => {});
    // A trigger that refuses new rows in the table named in FailAt
    await prisma.$executeRaw`CREATE TABLE "FailAt" (name text)`;
    await prisma.$executeRaw`
        CREATE FUNCTION fail_insert() RETURNS trigger LANGUAGE plpgsql AS $f$
        BEGIN
            IF EXISTS (SELECT 1 FROM "FailAt" WHERE name = TG_TABLE_NAME) THEN RAISE EXCEPTION 'private detail'; END IF;
            RETURN NEW;
        END $f$`;
    await prisma.$executeRaw`
        DO $d$ DECLARE name text; BEGIN
            FOREACH name IN ARRAY ARRAY['Order', 'OrderAddress', 'OrderItem', 'OrderItemExtra', 'OrderEvent', 'Notification'] LOOP
                EXECUTE format('CREATE TRIGGER fail_insert BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION fail_insert()', name);
            END LOOP;
        END $d$`;

    const body = order({ items: [cartItem(), cartItem({ extraSlugs: ["extra-tahini"] })] });
    for (const name of ["Order", "OrderAddress", "OrderItem", "OrderItemExtra", "OrderEvent", "Notification"]) {
        await prisma.$executeRaw`INSERT INTO "FailAt" VALUES (${name})`;
        await assertRefused(() => place(body), 500, { error: "Something went wrong" });
        await prisma.$executeRaw`DELETE FROM "FailAt"`;
    }
    // The key wasn't used up by the failures
    await assertPlaced(place(body));
});

test("the database menu takes orders in production too", async () => {
    const mode = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
        const { id, total } = await assertPlaced(place());
        assert.deepEqual([total, (await readOrder(id)).items[0].productId], ["80.00", menu.hawawshi.id]);
    } finally {
        if (mode === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = mode;
    }
});

// ---------- After the order ----------

test("later changes to the menu don't touch the order", async () => {
    const placed = await assertPlaced(place(order({ items: [cartItem({ extraSlugs: ["extra-tahini"] })] })));
    const old = JSON.stringify(await readOrder(placed.id));
    const { id } = menu.hawawshi;

    await prisma.product.update({ where: { id }, data: { nameAr: "اسم جديد", nameEn: "New name", slug: "new-slug" } });
    await prisma.productVariant.update({ where: { id: menu.hawawshi.spicy }, data: { price: 99, archivedAt: new Date() } });
    await prisma.product.update({ where: { id: menu.tahini.id }, data: { basePrice: 50 } });
    try {
        assert.equal(JSON.stringify(await readOrder(placed.id)), old);
    } finally {
        await prisma.product.update({ where: { id }, data: { nameAr: "حواوشي", nameEn: "Hawawshi", slug: "hawawshi" } });
        await prisma.productVariant.update({ where: { id: menu.hawawshi.spicy }, data: { price: 60, archivedAt: null } });
        await prisma.product.update({ where: { id: menu.tahini.id }, data: { basePrice: 5 } });
    }
});

test("later changes to the address or the profile don't touch the order", async () => {
    const other = await signUp({ phoneNumber, name: "Old Name" });
    const id = await addAddress(other);
    const placed = await assertPlaced(place(order({ addressId: id }), other.cookie));
    const old = JSON.stringify(await readOrder(placed.id));

    await prisma.address.update({ where: { id }, data: { formattedAddress: "New Street", latitude: 6, buildingNumber: "77" } });
    await prisma.user.update({ where: { id: other.id }, data: { name: "New Name", phoneNumber: "01199999999" } });
    assert.equal(JSON.stringify(await readOrder(placed.id)), old);
    await prisma.address.delete({ where: { id } });
    assert.equal(JSON.stringify(await readOrder(placed.id)), old);
});

test("the restaurant sees the order and can accept it", async () => {
    const headers = admin.cookie;
    const exact = await prisma.address.create({
        data: { customerId: customer.id, label: "x", formattedAddress: "المعادي، شارع ٩", latitude: 1.234567, longitude: 7.654321 },
    });
    // More than ten, so the order of the items can't be right by luck
    const items = Array.from({ length: 12 }, (_, index) => cartItem({ customerNotes: `note ${index}`, extraSlugs: ["extra-tahini"] }));
    const placed = await assertPlaced(place(order({ addressId: exact.id, items })));

    const { data: list } = await adminOrders(`?search=%23${placed.number}&status=PENDING`, { headers });
    assert.deepEqual(
        list.data.map(({ id, customerName, total, deliveryAddress, driver }) => [id, customerName, total, deliveryAddress, driver]),
        [[placed.id, "Nour Ahmed", "800.00", "المعادي، شارع ٩", null]],
    );

    const { data: { data: details } } = await adminOrderDetails(placed.id, { headers });
    assert.deepEqual([details.status, details.subtotal, details.deliveryFee, details.total], ["PENDING", "780.00", "20.00", "800.00"]);
    assert.deepEqual([details.deliveryAddress.latitude, details.deliveryAddress.longitude, details.deliveryAddress.zoneName], [1.234567, 7.654321, "Test"]);
    assert.deepEqual(details.items.map(({ customerNotes }) => customerNotes), items.map(({ customerNotes }) => customerNotes));
    assert.deepEqual([details.items[0].lineTotal, details.items[0].extras[0].nameEn, details.items[0].extras[0].unitPrice], ["65.00", "Tahini", "5.00"]);
    assert.deepEqual(
        details.events.map(({ action, fromStatus, toStatus, createdAt, actor }) => [action, fromStatus, toStatus, createdAt, actor]),
        [["CREATED", null, "PENDING", placed.createdAt, { id: customer.id, name: "Nour Ahmed" }]],
    );

    assert.equal((await orderAction("accept", placed.id, { headers })).status, 200);
    assert.equal((await adminOrderDetails(placed.id, { headers })).data.data.status, "IN_PROGRESS");
});
