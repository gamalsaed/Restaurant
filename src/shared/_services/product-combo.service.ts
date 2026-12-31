import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ComboItemData } from "../_schemas/admin-products.schema";
import type { ComboComponent, MissingComponent } from "../_types/admin-products.types";
import {
  type ComponentProduct,
  combosSlug,
  getComboTotal,
  getComboUnits,
  getComponentProblem,
  getCurrentPrice,
  isSameComponent,
  minComboUnits,
} from "../_utils/combo.utils";
import { ConflictError } from "../_utils/service-error.utils";

type Transaction = Prisma.TransactionClient;

const componentSelect = {
  nameAr: true,
  nameEn: true,
  status: true,
  isAvailable: true,
  isAddon: true,
  pricingType: true,
  basePrice: true,
  priceVerified: true,
  discountPercent: true,
  discountStartsAt: true,
  discountEndsAt: true,
  category: { select: { isActive: true, slug: true } },
  variants: {
    where: { archivedAt: null },
    select: { id: true, price: true, priceVerified: true, isAvailable: true },
  },
  _count: { select: { comboItems: true } },
} satisfies Prisma.ProductSelect;

export const comboItemsSelect = {
  orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
  select: {
    productId: true,
    variantId: true,
    quantity: true,
    product: { select: componentSelect },
    variant: { select: { nameAr: true, nameEn: true } },
  },
} satisfies Prisma.Product$comboItemsArgs;

type ComponentRow = Prisma.ProductGetPayload<{ select: typeof componentSelect }>;
export type ComboItemRow = Prisma.ComboItemGetPayload<{ select: (typeof comboItemsSelect)["select"] }>;

// One with items, or one in the combos category that nobody gave items yet
export const isCombo = (product: {
  pricingType: string;
  isAddon: boolean;
  category: { slug: string };
  _count: { comboItems: number };
}) =>
  product._count.comboItems > 0 ||
  (product.pricingType === "FIXED" && !product.isAddon && product.category.slug === combosSlug);

// The same rule for the database, so keep the two together
export const isComboWhere: Prisma.ProductWhereInput = {
  OR: [{ comboItems: { some: {} } }, { pricingType: "FIXED", isAddon: false, category: { slug: combosSlug } }],
};

const toComponentProduct = (product: ComponentRow): ComponentProduct => ({ ...product, isCombo: isCombo(product) });

export const toComboComponent = ({ product, variant, ...item }: ComboItemRow): ComboComponent => ({
  ...item,
  nameAr: product.nameAr,
  nameEn: product.nameEn,
  variantNameAr: variant?.nameAr ?? null,
  variantNameEn: variant?.nameEn ?? null,
  problem: getComponentProblem(toComponentProduct(product), item.variantId),
});

// The items customers can't get now. Empty means the combo can be sold
export const getMissingComponents = (items: ComboItemRow[]): MissingComponent[] =>
  items
    .map(toComboComponent)
    .flatMap(({ productId, variantId, nameAr, nameEn, variantNameAr, variantNameEn, problem }) =>
      problem ? [{ productId, variantId, nameAr, nameEn, variantNameAr, variantNameEn, reason: problem }] : [],
    );

const unavailable = () => new ConflictError("COMBO_COMPONENT_UNAVAILABLE", "An item of the combo can't be sold now");

// The products have to be locked before. New items are checked, the ones it already had may stay as they are:
// a missing one stops the combo by itself
export async function saveComboItems(tx: Transaction, comboId: string, items: ComboItemData[], isPublished: boolean) {
  const saved = await tx.comboItem.findMany({ where: { comboId }, orderBy: comboItemsSelect.orderBy });
  const isSame =
    saved.length === items.length &&
    saved.every((old, index) => isSameComponent(old, items[index]) && old.quantity === items[index].quantity);
  if (isSame) return;

  const added = items.filter((item) => !saved.some((old) => isSameComponent(old, item)));
  const products = await tx.product.findMany({
    where: { id: { in: added.map(({ productId }) => productId) } },
    select: { id: true, ...componentSelect },
  });
  for (const { productId, variantId } of added) {
    const product = products.find(({ id }) => id === productId);
    if (!product || productId === comboId) throw unavailable();
    const problem = getComponentProblem(toComponentProduct(product), variantId);
    // A draft can wait for an item that isn't ready, but not for one that can never be in a combo
    const isImpossible = problem === "NOT_ALLOWED" || problem === "CHOICE_GONE" || problem === "ARCHIVED";
    const hasWrongChoice = product.pricingType === "VARIANT" ? !product.variants.some(({ id }) => id === variantId) : !!variantId;
    if (isImpossible || hasWrongChoice || (problem && isPublished)) throw unavailable();
  }

  // Nothing points at these rows
  await tx.comboItem.deleteMany({ where: { comboId } });
  await tx.comboItem.createMany({ data: items.map((item, displayOrder) => ({ ...item, comboId, displayOrder })) });
}

export function checkComboSize(items: { quantity: number }[]) {
  if (getComboUnits(items) < minComboUnits) {
    throw new ConflictError("COMBO_NOT_READY", "A combo on sale needs at least two items");
  }
}

export function checkComboComponents(items: ComboItemRow[]) {
  if (getMissingComponents(items).length > 0) throw unavailable();
}

// The admin chose the price of the combo next to this number, so it has to be the real one
export function checkComboTotal(items: ComboItemRow[], expected: number | null) {
  const now = Date.now();
  const total = getComboTotal(
    items.map(({ product, variantId, quantity }) => ({
      price: getCurrentPrice(toComponentProduct(product), variantId, now),
      quantity,
    })),
  );
  if (total !== expected) {
    throw new ConflictError("COMBO_PRICES_CHANGED", "The prices of the items have changed");
  }
}
