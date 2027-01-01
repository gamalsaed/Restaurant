import "server-only";

import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { maxExtras, type SentChoice } from "../_schemas/admin-products.schema";
import type { AuditActor } from "../_types/admin-activity.types";
import type { AdminProductExtra } from "../_types/admin-products.types";
import { ConflictError, ServiceError } from "../_utils/service-error.utils";
import { getChanges, saveAuditEvent } from "./audit.service";
import { lockProducts } from "./product-order.service";

type Transaction = Prisma.TransactionClient;
type Price = Prisma.Decimal | null;

// Zero is not a price here
export const hasPrice = (price: Price) => price !== null && price.gt(0);

const isSamePrice = (a: Price, b: Price) => (a === null || b === null ? a === b : a.equals(b));

// The price to save, and if someone stands behind it. A new price has to be confirmed again
export function getNewPrice(
  saved: { price: Price; priceVerified: boolean },
  sent: { price?: string | null; confirmedPrice?: string },
) {
  const price = sent.price === undefined ? saved.price : sent.price === null ? null : new Prisma.Decimal(sent.price);
  if (sent.confirmedPrice === undefined) {
    return { price, priceVerified: saved.priceVerified && isSamePrice(price, saved.price) };
  }
  // Nothing is confirmed except the exact price the admin saw
  if (!hasPrice(price) || !price?.equals(sent.confirmedPrice)) {
    throw new ConflictError("PRODUCT_NOT_READY", "The confirmed price is not the saved one");
  }
  return { price, priceVerified: true };
}

// ---------- Choices ----------

// Orders and combos point at these rows, so they are never deleted or made again.
// The product has to be locked before
export async function saveChoices(
  tx: Transaction,
  productId: string,
  sent: SentChoice[],
  archivedIds: string[],
  isPublished: boolean,
) {
  const saved = await tx.productVariant.findMany({ where: { productId } });
  const savedById = new Map(saved.map((choice) => [choice.id, choice]));
  const live = saved.filter(({ archivedAt }) => !archivedAt);

  // Every saved choice has to be named once, or one could disappear without anyone asking for it.
  // This refuses the choices of another product too
  const named = [...sent.flatMap(({ id }) => id ?? []), ...archivedIds];
  if (named.length !== live.length || !live.every(({ id }) => named.includes(id))) {
    throw new ConflictError("CHOICES_CHANGED", "These are not the choices of this product now");
  }

  // The database keeps the name of an archived choice taken
  const archivedByName = new Map(
    saved.filter(({ id, archivedAt }) => archivedAt || archivedIds.includes(id)).map((choice) => [choice.nameAr, choice]),
  );

  const rows = sent.map((choice, displayOrder) => {
    const old = choice.id ? savedById.get(choice.id) : undefined;
    const sameName = archivedByName.get(choice.nameAr);
    if (old && sameName) throw new ConflictError("CHOICE_NAME_TAKEN", "An archived choice has this name");

    // Adding an archived choice again brings it back, with a price someone has to confirm again
    const row = old ?? (sameName && { ...sameName, priceVerified: false });
    const data = {
      nameAr: choice.nameAr,
      nameEn: choice.nameEn === undefined ? (row?.nameEn ?? null) : choice.nameEn,
      ...getNewPrice(old ?? { price: null, priceVerified: false }, choice),
      isAvailable: choice.isAvailable,
      displayOrder,
      archivedAt: null,
    };
    const isNewOnSale = !old?.isAvailable || !isSamePrice(old.price, data.price);
    if (isPublished && data.isAvailable && !hasPrice(data.price) && isNewOnSale) {
      throw new ConflictError("PRODUCT_NOT_READY", "A choice on sale needs a price");
    }
    return { row, data };
  });

  const kept = new Set(rows.flatMap(({ row }) => row?.id ?? []));
  const archived = archivedIds.filter((id) => !kept.has(id));
  // Turning one off is fine, the combo stops by itself then
  const inCombo = await tx.comboItem.findFirst({
    where: { variantId: { in: archived }, combo: { status: { not: "ARCHIVED" } } },
    select: { id: true },
  });
  if (inCombo) throw new ConflictError("CHOICE_IN_COMBO", "A combo still has this choice");

  if (archived.length > 0) {
    await tx.productVariant.updateMany({ where: { id: { in: archived }, productId }, data: { archivedAt: new Date() } });
  }

  const changed = rows.flatMap(({ row, data }) =>
    row &&
    (row.archivedAt ||
      row.nameAr !== data.nameAr ||
      row.nameEn !== data.nameEn ||
      !isSamePrice(row.price, data.price) ||
      savedById.get(row.id)?.priceVerified !== data.priceVerified ||
      row.isAvailable !== data.isAvailable ||
      row.displayOrder !== data.displayOrder)
      ? [{ row, data }]
      : [],
  );
  // Two choices can swap names, and no name can be taken twice even for a moment
  const renamed = changed.filter(({ row, data }) => row.nameAr !== data.nameAr).map(({ row }) => row.id);
  if (renamed.length > 1) {
    await tx.$executeRaw`UPDATE "ProductVariant" SET "nameAr" = "id" WHERE "id" IN (${Prisma.join(renamed)})`;
  }
  for (const { row, data } of changed) {
    await tx.productVariant.update({ where: { id: row.id, productId }, data });
  }
  await tx.productVariant.createMany({
    data: rows.flatMap(({ row, data }) => (row ? [] : [{ ...data, productId }])),
  });
}

// ---------- Extras ----------

export const extraSelect = {
  id: true,
  nameAr: true,
  nameEn: true,
  basePrice: true,
  priceVerified: true,
  status: true,
  isAvailable: true,
  isAddon: true,
  pricingType: true,
  category: { select: { isActive: true } },
} satisfies Prisma.ProductSelect;

type ExtraRow = Prisma.ProductGetPayload<{ select: typeof extraSelect }>;

const canBeLinked = (extra: ExtraRow) =>
  extra.isAddon &&
  extra.pricingType === "FIXED" &&
  extra.status === "PUBLISHED" &&
  extra.priceVerified &&
  hasPrice(extra.basePrice);

export const toExtra = (extra: ExtraRow): AdminProductExtra => ({
  id: extra.id,
  nameAr: extra.nameAr,
  nameEn: extra.nameEn,
  price: extra.basePrice?.toFixed(2) ?? null,
  isReady: canBeLinked(extra) && extra.isAvailable && extra.category.isActive,
});

// Check requireAdmin before calling it
export async function getLinkableExtras(): Promise<AdminProductExtra[]> {
  const extras = await prisma.product.findMany({
    where: { isAddon: true, pricingType: "FIXED", status: "PUBLISHED", priceVerified: true, basePrice: { gt: 0 } },
    orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
    select: extraSelect,
  });
  return extras.map(toExtra);
}

// Only the links change, never the extras themselves. An old link may stay even if its extra isn't ready now
export async function saveExtras(tx: Transaction, productId: string, ids: string[], linkedIds: string[], isAddon: boolean) {
  if (ids.join() === linkedIds.join()) return;

  const added = ids.filter((id) => !linkedIds.includes(id));
  if (added.length > 0) {
    // Locked until the end, so none of them can be archived in between
    await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" IN (${Prisma.join(added)}) ORDER BY "id" FOR SHARE`;
    const extras = await tx.product.findMany({ where: { id: { in: added } }, select: extraSelect });
    if (isAddon || added.includes(productId) || extras.filter(canBeLinked).length !== added.length) {
      throw new ConflictError("EXTRA_UNAVAILABLE", "This extra can't be added to the product");
    }
  }

  await tx.productExtra.deleteMany({ where: { productId } });
  await tx.productExtra.createMany({ data: ids.map((extraId, displayOrder) => ({ productId, extraId, displayOrder })) });
}

// Offers the add-on with every product that doesn't have it yet, last in its list.
// Only the products there are now, a later one picks its own. Check requireAdmin before calling it
export async function linkExtraToAll(actor: AuditActor, extraId: string, exceptId?: string) {
  return prisma.$transaction(
    async (tx) => {
      await lockProducts(tx);
      // Locked until the end, so it can't be archived in between
      await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${extraId} FOR SHARE`;
      const extra = await tx.product.findUnique({ where: { id: extraId }, select: extraSelect });
      if (!extra) throw new ServiceError("not-found", "Product not found");
      if (!canBeLinked(extra)) throw new ConflictError("EXTRA_UNAVAILABLE", "This extra can't be added to products");

      const products = await tx.$queryRaw<{ id: string }[]>`
        SELECT p."id" FROM "Product" p
        WHERE NOT p."isAddon" AND p."status" <> 'ARCHIVED' AND p."id" <> ${exceptId ?? ""}
          AND NOT EXISTS (SELECT 1 FROM "ProductExtra" e WHERE e."productId" = p."id" AND e."extraId" = ${extraId})
          AND (SELECT COUNT(*) FROM "ProductExtra" e WHERE e."productId" = p."id") < ${maxExtras}
        ORDER BY p."id" FOR UPDATE`;
      if (products.length === 0) return 0;

      const ids = products.map(({ id }) => id);
      const last = await tx.productExtra.groupBy({
        by: ["productId"],
        where: { productId: { in: ids } },
        _max: { displayOrder: true },
      });
      const lastById = new Map(last.map(({ productId, _max }) => [productId, _max.displayOrder ?? 0]));
      const { count } = await tx.productExtra.createMany({
        data: ids.map((productId) => ({ productId, extraId, displayOrder: (lastById.get(productId) ?? -1) + 1 })),
        // Another admin may have just linked one of them
        skipDuplicates: true,
      });
      // A form opened before this has an old list of add-ons, so it must not save over it
      await tx.product.updateMany({ where: { id: { in: ids } }, data: { updatedAt: new Date() } });
      if (count > 0) {
        await saveAuditEvent(tx, actor, {
          action: "LINKED_TO_ALL",
          entity: "PRODUCT",
          id: extraId,
          name: extra.nameAr,
          changes: getChanges(null, { linkedProducts: count }),
        });
      }
      return count;
    },
    { timeout: 15_000 },
  );
}
