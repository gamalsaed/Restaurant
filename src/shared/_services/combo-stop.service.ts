import "server-only";

import { type ComboAction, type ComboStop, type NotificationType, Prisma } from "@/generated/prisma/client";
import { activeStaffWith } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import type { ComboDecision } from "../_schemas/admin-products.schema";
import type { MissingComponent } from "../_types/admin-products.types";
import { isSameComponent } from "../_utils/combo.utils";
import { ConflictError, ServiceError } from "../_utils/service-error.utils";
import { checkComboComponents, comboItemsSelect, getMissingComponents } from "./product-combo.service";
import { lockProducts } from "./product-order.service";

type Transaction = Prisma.TransactionClient;
type AutomaticAction = Extract<ComboAction, "STOPPED" | "PARTLY_RECOVERED" | "READY">;

const notificationTypes = {
  STOPPED: "COMBO_STOPPED",
  PARTLY_RECOVERED: "COMBO_PARTLY_RECOVERED",
  READY: "COMBO_READY",
} satisfies Record<AutomaticAction, NotificationType>;

// Raw, so updatedAt stays: nothing the admin typed changed, and an open form can still be saved
async function setComboStop(tx: Transaction, ids: string[], stop: ComboStop | null) {
  if (ids.length === 0) return;
  await tx.$executeRaw`UPDATE "Product" SET "comboStop" = ${stop}::"ComboStop" WHERE "id" IN (${Prisma.join(ids)})`;
}

type NewEvent = { comboId: string; action: AutomaticAction; components: MissingComponent[] };

// All at once, a category can stop many combos
async function addEvents(tx: Transaction, data: NewEvent[]) {
  if (data.length === 0) return;
  const events = await tx.comboEvent.createManyAndReturn({ data, select: { id: true, comboId: true } });
  const admins = await tx.user.findMany({ where: activeStaffWith("menu.manage"), select: { id: true } });
  const actions = new Map(data.map(({ comboId, action }) => [comboId, action]));
  await tx.notification.createMany({
    data: events.flatMap(({ id: comboEventId, comboId }) => {
      const type = notificationTypes[actions.get(comboId)!];
      return admins.map(({ id }) => ({ recipientId: id, comboEventId, type }));
    }),
  });
}

// What happened since the last event. Null means nothing the admins don't know already
function getNewAction(stop: ComboStop | null, missing: MissingComponent[], known: MissingComponent[]): AutomaticAction | null {
  if (missing.length === 0) return stop === "BLOCKED" ? "READY" : null;
  if (stop !== "BLOCKED") return "STOPPED";
  if (missing.some((item) => !known.some((old) => isSameComponent(old, item)))) return "STOPPED";
  return missing.length < known.length ? "PARTLY_RECOVERED" : null;
}

// Stops the combos on sale that lost an item, and notices when their items are back. It never starts one again.
// Call one of the two below before and after every change, in the same transaction and with the products locked.
// "Before" catches what changed without this code, like a category that was turned off in the database
async function syncCombosWhere(tx: Transaction, affected: Prisma.ProductWhereInput) {
  const combos = await tx.product.findMany({
    where: {
      status: "PUBLISHED",
      AND: [
        affected,
        { OR: [{ isAvailable: true }, { comboStop: { not: null } }] },
      ],
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      isAvailable: true,
      comboStop: true,
      comboItems: comboItemsSelect,
      comboEvents: { orderBy: { id: "desc" }, take: 1, select: { components: true } },
    },
  });

  const turnedOff: string[] = [];
  const events: NewEvent[] = [];
  for (const { id, isAvailable, comboStop, comboItems, comboEvents } of combos) {
    // An admin turned it off. That is their own decision now, not a stop
    if (!isAvailable) {
      turnedOff.push(id);
      continue;
    }
    if (comboStop === "KEPT_OFF") continue;

    const missing = getMissingComponents(comboItems);
    const action = getNewAction(comboStop, missing, (comboEvents[0]?.components ?? []) as MissingComponent[]);
    if (action) events.push({ comboId: id, action, components: missing });
  }

  await addEvents(tx, events);
  const idsOf = (isReady: boolean) =>
    events.filter(({ action }) => (action === "READY") === isReady).map(({ comboId }) => comboId);
  await setComboStop(tx, turnedOff, null);
  await setComboStop(tx, idsOf(true), "READY");
  await setComboStop(tx, idsOf(false), "BLOCKED");
}

// The product itself if it is a combo, and every combo that has it
export const syncCombos = (tx: Transaction, productId: string) =>
  syncCombosWhere(tx, {
    OR: [{ id: productId, comboItems: { some: {} } }, { comboItems: { some: { productId } } }],
  });

// Every combo with an item from this category. The combos inside it aren't missing anything, they are only hidden
export const syncCategoryCombos = (tx: Transaction, categoryId: string) =>
  syncCombosWhere(tx, { comboItems: { some: { product: { categoryId } } } });

// The only way a stopped combo starts again. eventId is the last thing the admin saw,
// so an answer to an old notification is refused. Check requireAdminMutation before calling it
export async function decideCombo(comboId: string, { eventId, decision }: ComboDecision, actorId: string) {
  const action = decision === "REACTIVATE" ? "REACTIVATED" : "KEPT_OFF";
  await prisma.$transaction(async (tx) => {
    await lockProducts(tx);
    const combo = await tx.product.findUnique({
      where: { id: comboId },
      select: {
        status: true,
        isAvailable: true,
        comboStop: true,
        comboItems: comboItemsSelect,
        comboEvents: { orderBy: { id: "desc" }, take: 2, select: { id: true, action: true } },
      },
    });
    if (!combo) throw new ServiceError("not-found", "Product not found");
    if (combo.status === "ARCHIVED") throw new ConflictError("PRODUCT_ARCHIVED", "Product is archived");

    const changed = () => new ConflictError("COMBO_STATE_CHANGED", "Something happened to the combo since then");
    const [last, before] = combo.comboEvents;
    if (combo.status !== "PUBLISHED" || !combo.isAvailable) throw changed();
    // The same answer again, from a second click or another admin
    if (last?.action === action && before?.id === eventId) return;
    if (!combo.comboStop || last?.id !== eventId) throw changed();

    if (action === "REACTIVATED") checkComboComponents(combo.comboItems);
    else if (combo.comboStop !== "READY") throw changed();

    await tx.comboEvent.create({ data: { comboId, action, actorId } });
    await setComboStop(tx, [comboId], action === "REACTIVATED" ? null : "KEPT_OFF");
  });
}
