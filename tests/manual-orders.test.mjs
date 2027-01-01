import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { load, stop } from "./setup.mjs";
import { addDriver, deliver } from "./driver.helpers.mjs";
import { addZone, adminOrders, orderAction, prisma, send, signUp } from "./helpers.mjs";
import { seedMenu } from "./fixtures.mjs";
import { dispatch } from "./trip.helpers.mjs";

const route = await load("app/api/admin/orders/manual/route.ts");
const { acceptsOrders } = await load("shared/_utils/opening-hours.utils.ts");
after(() => stop(prisma));

test("hours use restaurant time, overnight, exclusive closing and manual override", () => {
  const hours = { automaticHours: true, isOpen: true, openingTime: "22:00", closingTime: "02:00", timezone: "Africa/Cairo" };
  const at = time => new Date("2026-01-01T" + time + ":00Z");
  assert.equal(acceptsOrders(hours, at("20:00")), true);
  assert.equal(acceptsOrders(hours, at("23:59")), true);
  assert.equal(acceptsOrders(hours, at("00:00")), false);
  assert.equal(acceptsOrders({ ...hours, isOpen: false }, at("21:00")), false);
  assert.equal(acceptsOrders({ ...hours, automaticHours: false }, at("00:00")), true);
});

test("manual orders check roles, guest reuse, prices, replay, attribution and separate history", async () => {
  const menu = await seedMenu();
  await addZone(0, 10, 20);
  await prisma.restaurantSettings.upsert({ where: { id: "restaurant" }, create: { nameAr: "Test" }, update: { isOpen: true } });
  const phoneNumber = "01012345678";
  const user = await signUp({ phoneNumber });
  const admin = await signUp({ role: "admin" });
  const cashier = await signUp({ role: "cashier" });
  const blocked = await signUp({ role: "admin", banned: true });
  const archived = await signUp({ role: "manager", archivedAt: new Date() });
  const post = (headers, body) => send(route, "POST", "/admin/orders/manual", { headers, body });
  const lookup = { action: "lookup", phoneNumber };
  assert.equal((await post({}, lookup)).status, 401);
  for (const account of [cashier, user, blocked, archived]) assert.equal((await post(account.bearer, lookup)).status, 403);
  const draft = {
    action: "preview", submissionKey: randomUUID(), source: "PHONE",
    buyer: { kind: "guest", name: "Guest A", phoneNumber },
    destination: { formattedAddress: "Street", latitude: 5, longitude: 5 },
    input: { buildingNumber: "4", items: [{ productSlug: "hawawshi", variantId: menu.hawawshi.spicy, quantity: 1 }] },
  };
  const quote = await post(cashier.cookie, draft);
  assert.equal(quote.status, 200, JSON.stringify(quote.data));
  const { total, ...prices } = quote.data.data;
  assert.ok(Number(total) > 0);
  const order = { ...draft, ...prices, action: "place" };
  assert.equal((await post(cashier.cookie, { ...order, expectedSubtotal: "0" })).status, 409);
  assert.equal((await post(cashier.cookie, { ...order, expectedDeliveryFee: "0" })).status, 409);
  assert.equal((await post(cashier.cookie, { ...order, operatorId: admin.id })).status, 400);
  const placed = await post(cashier.bearer, order);
  assert.equal(placed.status, 201, JSON.stringify(placed.data));
  assert.equal((await post(cashier.cookie, order)).status, 200);
  const saved = await prisma.order.findUniqueOrThrow({ where: { id: placed.data.data.id } });
  assert.equal(saved.customerId, null);
  assert.equal(saved.operatorId, cashier.id);
  assert.equal(saved.source, "PHONE");
  const driver = await addDriver();
  assert.equal((await orderAction("accept", saved.id, { headers: cashier.cookie })).status, 200);
  assert.equal((await orderAction("assign", saved.id, { headers: admin.bearer, body: { driverId: driver.id } })).status, 200);
  const attempt = await prisma.deliveryAttempt.findFirstOrThrow({ where: { orderId: saved.id } });
  assert.equal((await dispatch(admin, attempt.tripId, [attempt.id], { headers: admin.bearer })).status, 200);
  assert.equal((await deliver(driver, attempt.id)).status, 200);
  assert.equal(await prisma.notification.count({ where: { recipientId: user.id, event: { orderId: saved.id } } }), 0);
  const feed = await load("app/api/admin/notifications/route.ts");
  const alerts = await send(feed, "GET", "/admin/notifications?include=outcomes", { headers: admin.cookie });
  assert.equal(alerts.data.unreadCount, 2);
  const matches = (await post(admin.cookie, lookup)).data.data;
  assert.ok(matches.some(row => row.id === saved.guestId));
  assert.ok(matches.some(row => row.id === user.id));
  const reuse = { ...order, submissionKey: randomUUID(), buyer: { ...order.buyer, id: saved.guestId } };
  assert.equal((await post(cashier.bearer, reuse)).status, 403);
  assert.equal((await post(admin.bearer, reuse)).status, 201);
  assert.equal(await prisma.guest.count(), 1);
  const registered = { ...order, submissionKey: randomUUID(), buyer: { kind: "registered", id: user.id, phoneNumber } };
  assert.equal((await post(admin.bearer, registered)).status, 201);
  assert.equal(await prisma.order.count({ where: { customerId: user.id } }), 1);
  for (const [kind, count] of [["guest", 2], ["registered", 1]]) {
    assert.equal((await adminOrders("?buyer=" + kind, { headers: admin.cookie })).data.data.length, count);
  }
});
