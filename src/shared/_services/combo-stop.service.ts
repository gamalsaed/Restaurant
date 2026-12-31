import "server-only";

import type { ComboAction, ComboStop, NotificationType, Prisma } from "@/generated/prisma/client";
import { activeWithRole } from "@/lib/permissions";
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
const setComboStop = (tx: Transaction, id: string, stop: ComboStop | null) =>
  tx.$executeRaw`UPDATE "Product" SET "comboStop" = ${stop}::"ComboStop" WHERE "id" = ${id}`;

async function addEvent(tx: Transaction, comboId: string, action: AutomaticAction, components: MissingComponent[]) {
  const { id: comboEventId } = await tx.comboEvent.create({ data: { comboId, action, components } });
  const admins = await tx.user.findMany({ where: activeWithRole("admin"), select: { id: true } });
  await tx.notification.createMany({
    data: admins.map(({ id }) => ({ recipientId: id, comboEventId, type: notificationTypes[action] })),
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
// Call it before and after every change to a product, in the same transaction and with the products locked.
// "Before" catches what changed without this code, like a category that was turned off in the database.
// If the app gets a way to turn a category off, that has to call it for its products too
export async function syncCombos(tx: Transaction, productId: string) {
  const combos = await tx.product.findMany({
    where: {
      status: "PUBLISHED",
      AND: [
        { OR: [{ id: productId, comboItems: { some: {} } }, { comboItems: { some: { productId } } }] },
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

  for (const { id, isAvailable, comboStop, comboItems, comboEvents } of combos) {
    // An admin turned it off. That is their own decision now, not a stop
    if (!isAvailable) {
      await setComboStop(tx, id, null);
      continue;
    }
    if (comboStop === "KEPT_OFF") continue;

    const missing = getMissingComponents(comboItems);
    const action = getNewAction(comboStop, missing, (comboEvents[0]?.components ?? []) as MissingComponent[]);
    if (!action) continue;
    await addEvent(tx, id, action, missing);
    await setComboStop(tx, id, action === "READY" ? "READY" : "BLOCKED");
  }
}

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
    await setComboStop(tx, comboId, action === "REACTIVATED" ? null : "KEPT_OFF");
  });
}
