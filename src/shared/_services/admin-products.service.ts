import "server-only";

import { getPagination } from "@/features/admin-orders/_utils/pagination.utils";
import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { hasOwnPrice, type AdminProductsQuery, type NewProduct, type ProductChanges } from "../_schemas/admin-products.schema";
import { applyDiscount } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import type { ActivityValues, AuditActor } from "../_types/admin-activity.types";
import type {
  AdminProduct,
  AdminProductDetails,
  AdminProductsPage,
  ProductKind,
} from "../_types/admin-products.types";
import { toSlug } from "../_utils/category-slug.utils";
import { combosSlug } from "../_utils/combo.utils";
import { ConflictError, ServiceError } from "../_utils/service-error.utils";
import { extraSelect, getNewPrice, hasPrice, saveChoices, saveExtras, toExtra } from "./admin-product-options.service";
import { getChanges, saveAuditEvent } from "./audit.service";
import { syncCombos } from "./combo-stop.service";
import {
  checkComboComponents,
  checkComboSize,
  checkComboTotal,
  comboItemsSelect,
  getMissingComponents,
  isCombo,
  isComboWhere,
  saveComboItems,
  toComboComponent,
} from "./product-combo.service";
import { getPlaces, lockProducts, placeProduct } from "./product-order.service";

type Transaction = Prisma.TransactionClient;

const productSelect = {
  id: true,
  sku: true,
  slug: true,
  nameAr: true,
  nameEn: true,
  descriptionAr: true,
  descriptionEn: true,
  imageUrl: true,
  category: { select: { id: true, slug: true, nameAr: true, nameEn: true, isActive: true } },
  pricingType: true,
  variantType: true,
  isAddon: true,
  basePrice: true,
  priceVerified: true,
  variants: {
    where: { archivedAt: null },
    orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
    select: { id: true, nameAr: true, nameEn: true, price: true, priceVerified: true, isAvailable: true },
  },
  status: true,
  isAvailable: true,
  isFeatured: true,
  comboStop: true,
  discountPercent: true,
  discountStartsAt: true,
  discountEndsAt: true,
  displayOrder: true,
  updatedAt: true,
  // The archived choices are counted too, they still belong to the product
  _count: { select: { variants: true, comboItems: true, inCombos: true, allowedExtras: true, extraFor: true } },
} satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

const detailsSelect = {
  ...productSelect,
  allowedExtras: {
    orderBy: [{ displayOrder: "asc" }, { extraId: "asc" }],
    select: { extra: { select: extraSelect } },
  },
  comboItems: comboItemsSelect,
  comboEvents: { orderBy: { id: "desc" }, take: 1, select: { id: true, action: true } },
} satisfies Prisma.ProductSelect;

type DetailsRow = Prisma.ProductGetPayload<{ select: typeof detailsSelect }>;

const kindFields = {
  SANDWICH: { pricingType: "VARIANT", variantType: "BREAD", isAddon: false },
  PLATE: { pricingType: "VARIANT", variantType: "SIZE", isAddon: false },
  OTHER: { pricingType: "VARIANT", variantType: "OTHER", isAddon: false },
  FIXED: { pricingType: "FIXED", variantType: null, isAddon: false },
  ADDON: { pricingType: "FIXED", variantType: null, isAddon: true },
  WEIGHT: { pricingType: "WEIGHT", variantType: null, isAddon: false },
  COMBO: { pricingType: "FIXED", variantType: null, isAddon: false },
} satisfies Record<ProductKind, Partial<Prisma.ProductUncheckedCreateInput>>;

function getKind(product: ProductRow): ProductKind {
  const { pricingType, variantType, isAddon } = product;
  if (isCombo(product)) return "COMBO";
  if (pricingType === "WEIGHT") return "WEIGHT";
  if (pricingType === "FIXED") return isAddon ? "ADDON" : "FIXED";
  if (variantType === "BREAD") return "SANDWICH";
  return variantType === "SIZE" ? "PLATE" : "OTHER";
}

const canChangeKind = ({ status, _count }: ProductRow) =>
  status === "DRAFT" && Object.values(_count).every((count) => count === 0);

function toAdminProduct(row: ProductRow, places: Map<string, number>): AdminProduct {
  const { _count, basePrice, variants, updatedAt, category, discountStartsAt, discountEndsAt, ...product } = row;
  const { id, nameAr, nameEn, isActive } = category;
  return {
    ...product,
    category: { id, nameAr, nameEn, isActive },
    kind: getKind(row),
    basePrice: basePrice?.toFixed(2) ?? null,
    variants: variants.map((variant) => ({ ...variant, price: variant.price?.toFixed(2) ?? null })),
    discountStartsAt: discountStartsAt?.toISOString() ?? null,
    discountEndsAt: discountEndsAt?.toISOString() ?? null,
    canChangeKind: canChangeKind(row),
    extraForCount: _count.extraFor,
    displayOrder: places.get(row.id) ?? row.displayOrder,
    updatedAt: updatedAt.toISOString(),
  };
}

// The admin sees the product's real place, 1 is the first in its category
async function toDetails(db: Transaction, { allowedExtras, comboItems, comboEvents, ...row }: DetailsRow): Promise<AdminProductDetails> {
  const places = await getPlaces(db, [row]);
  return {
    ...toAdminProduct(row, places),
    extras: allowedExtras.map(({ extra }) => toExtra(extra)),
    comboItems: comboItems.map(toComboComponent),
    comboEvent: comboEvents[0] ?? null,
  };
}

const typeFilters = {
  products: { isAddon: false, NOT: isComboWhere },
  extras: { isAddon: true, NOT: isComboWhere },
  combos: isComboWhere,
  // Any saved discount: running, starting later or over
  discounts: { discountPercent: { not: null } },
} satisfies Record<NonNullable<AdminProductsQuery["type"]>, Prisma.ProductWhereInput>;

// The switch alone isn't enough for a product on sale: its category can be off.
// A combo can also be stopped, or miss an item without a recorded stop.
// Only reads, so filtering the list never stops a combo or sends an alert
async function filterAvailability(
  db: Transaction,
  where: Prisma.ProductWhereInput,
  availability: AdminProductsQuery["availability"],
): Promise<Prisma.ProductWhereInput> {
  if (!availability) return where;
  const combos = await db.product.findMany({
    where: { ...where, status: "PUBLISHED", isAvailable: true, comboStop: null, comboItems: { some: {} } },
    select: { id: true, comboItems: comboItemsSelect },
  });
  const brokenIds = combos.filter(({ comboItems }) => getMissingComponents(comboItems).length > 0).map(({ id }) => id);
  const isOffSale: Prisma.ProductWhereInput = {
    status: "PUBLISHED",
    OR: [{ category: { isActive: false } }, { comboStop: { not: null } }, ...(brokenIds.length > 0 ? [{ id: { in: brokenIds } }] : [])],
  };
  return {
    AND: [where, availability === "available" ? { isAvailable: true, NOT: isOffSale } : { OR: [{ isAvailable: false }, isOffSale] }],
  };
}

// Check requireAdmin before calling any of these

// Archived products are not listed
export async function getAdminProducts(query: AdminProductsQuery): Promise<AdminProductsPage> {
  const { page, limit, type, search, categoryId, availability } = query;
  // % and _ mean "anything" to the database, but here they are normal characters
  const contains = { contains: search?.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } as const;
  const matches: Prisma.ProductWhereInput = {
    status: { not: "ARCHIVED" },
    categoryId,
    ...(search && { OR: [{ nameAr: contains }, { nameEn: contains }, { sku: contains }] }),
    // Apart from the search, both can have an OR
    ...(type && { AND: [typeFilters[type]] }),
  };

  // All of them see the same data, so the total always fits the rows
  const { total, rows } = await prisma.$transaction(
    async (tx) => {
      const where = await filterAvailability(tx, matches, availability);
      return {
        total: await tx.product.count({ where }),
        rows: await tx.product.findMany({
          where,
          // The order of the customer menu
          orderBy: [{ category: { displayOrder: "asc" } }, { displayOrder: "asc" }, { id: "asc" }],
          skip: (page - 1) * limit,
          take: limit,
          select: productSelect,
        }),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
  const places = await getPlaces(prisma, rows);
  return { data: rows.map((row) => toAdminProduct(row, places)), pagination: getPagination(page, limit, total) };
}

export async function getAdminProduct(id: string): Promise<AdminProductDetails> {
  const product = await prisma.product.findUnique({ where: { id }, select: detailsSelect });
  if (!product) throw new ServiceError("not-found", "Product not found");
  return toDetails(prisma, product);
}

// Locked until the product is saved, so the category can't be turned off in between.
// Combos and other products never share a category, unless they did before there was a page for combos
async function checkCategory(tx: Transaction, id: string, isForCombo?: boolean) {
  const [category] = await tx.$queryRaw<{ isActive: boolean; slug: string }[]>`
    SELECT "isActive", "slug" FROM "Category" WHERE "id" = ${id} FOR SHARE`;
  const isWrong = isForCombo !== undefined && isForCombo !== (category?.slug === combosSlug);
  if (!category?.isActive || isWrong) {
    throw new ConflictError("CATEGORY_UNAVAILABLE", "This category can't take products now");
  }
}

// Starts every change: other changes wait, and an old copy is refused
async function openProduct(tx: Transaction, id: string, updatedAt: Date) {
  await lockProducts(tx);
  await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${id} FOR UPDATE`;
  const product = await tx.product.findUnique({ where: { id }, select: detailsSelect });
  if (!product) throw new ServiceError("not-found", "Product not found");
  if (product.status === "ARCHIVED") throw new ConflictError("PRODUCT_ARCHIVED", "Product is archived");
  if (product.updatedAt.getTime() !== updatedAt.getTime()) {
    throw new ConflictError("PRODUCT_CHANGED", "Product was changed by someone else");
  }
  await syncCombos(tx, id);
  // Its real place, so the history can tell if it moved
  const places = await getPlaces(tx, [product]);
  return { ...product, displayOrder: places.get(id) ?? product.displayOrder };
}

// What the activity page says about a product. Long texts and lists are only compared
const getAuditValues = (product: DetailsRow): ActivityValues => ({
  name: product.nameAr,
  nameEn: product.nameEn,
  category: product.category.nameAr,
  kind: getKind(product),
  price: product.basePrice?.toFixed(2) ?? null,
  priceVerified: product.priceVerified,
  discountPercent: product.discountPercent,
  discountStartsAt: product.discountStartsAt?.toISOString() ?? null,
  discountEndsAt: product.discountEndsAt?.toISOString() ?? null,
  productStatus: product.status,
  isAvailable: product.isAvailable,
  isFeatured: product.isFeatured,
  comboItems:
    product.comboItems
      .map(({ product: { nameAr }, variant, quantity }) => `${quantity}× ${nameAr}${variant ? ` (${variant.nameAr})` : ""}`)
      .join("، ") || null,
  choices: JSON.stringify(product.variants.map(({ id, nameAr, nameEn }) => [id, nameAr, nameEn])),
  description: JSON.stringify([product.descriptionAr, product.descriptionEn]),
  image: product.imageUrl,
  extras: product.allowedExtras.map(({ extra }) => extra.id).join(),
  displayOrder: product.displayOrder,
});

function getChoiceChanges(before: DetailsRow["variants"], after: DetailsRow["variants"]) {
  const ids = [...new Set([...before, ...after].map(({ id }) => id))];
  return ids.flatMap((id) => {
    const [old, now] = [before, after].map((choices) => choices.find((choice) => choice.id === id));
    const { nameAr, nameEn } = (now ?? old)!;
    const getValues = (choice = old): ActivityValues => ({
      price: choice?.price?.toFixed(2) ?? null,
      // For a choice that came or went the price says enough
      ...(old && now && { priceVerified: choice!.priceVerified, isAvailable: choice!.isAvailable }),
    });
    return getChanges(old ? getValues(old) : {}, now ? getValues(now) : { price: null }, { nameAr, nameEn });
  });
}

type ProductAction = "CREATED" | "UPDATED" | "PUBLISHED" | "ARCHIVED" | "PRICE_CONFIRMED";

function saveProductEvent(
  tx: Transaction,
  actor: AuditActor,
  action: ProductAction,
  before: DetailsRow | null,
  after: DetailsRow,
) {
  return saveAuditEvent(tx, actor, {
    action,
    entity: getKind(after) === "COMBO" ? "COMBO" : "PRODUCT",
    id: after.id,
    name: after.nameAr,
    changes: [
      ...getChanges(before && getAuditValues(before), getAuditValues(after)),
      ...getChoiceChanges(before?.variants ?? [], after.variants),
    ],
  });
}

// Ends every change: the combos that have this product may have to stop now
async function closeProduct(tx: Transaction, saved: DetailsRow, actor: AuditActor, action: ProductAction) {
  const { id } = saved;
  await syncCombos(tx, id);
  const product = await tx.product.findUniqueOrThrow({ where: { id }, select: detailsSelect });
  const details = await toDetails(tx, product);
  // An archived product has no place, that isn't a move
  const displayOrder = action === "ARCHIVED" ? saved.displayOrder : details.displayOrder;
  await saveProductEvent(tx, actor, action, saved, { ...product, displayOrder });
  return details;
}

// Many choices are many small steps, and the database can be far away
const longTransaction = { timeout: 15_000 };

// Saved on every change, even if only a choice or an extra changed. Always later than the old date,
// so a copy from before the change is refused
const getNewDate = (old: Date) => new Date(Math.max(Date.now(), old.getTime() + 1));

// What the customer can pick and pay for: the choices on sale, or the product itself
function getOffers({ pricingType, basePrice, priceVerified, variants }: ProductRow) {
  if (pricingType === "VARIANT") return variants.filter(({ isAvailable }) => isAvailable);
  return [{ price: basePrice, priceVerified }];
}

// The menu shows whole pounds, so a big discount can leave nothing to pay
function checkDiscountedPrices({ pricingType, basePrice, variants, discountPercent }: ProductRow) {
  if (!discountPercent || discountPercent >= 100) return;
  const prices = pricingType === "VARIANT" ? variants.map(({ price }) => price) : [basePrice];
  if (prices.some((price) => hasPrice(price) && applyDiscount(Number(price), discountPercent) <= 0)) {
    throw new ConflictError("DISCOUNT_TOO_BIG", "This discount leaves nothing to pay");
  }
}

const hasAllPrices = (product: ProductRow) => {
  const offers = getOffers(product);
  return offers.length > 0 && offers.every(({ price }) => hasPrice(price));
};

// The only way a product gets published
async function publish(tx: Transaction, product: DetailsRow) {
  if (!hasAllPrices(product) || !getOffers(product).every(({ priceVerified }) => priceVerified)) {
    throw new ConflictError("PRODUCT_NOT_READY", "Everything on sale needs a confirmed price first");
  }
  if (getKind(product) === "COMBO") {
    checkComboSize(product.comboItems);
    checkComboComponents(product.comboItems);
  }
  await checkCategory(tx, product.category.id);
  return tx.product.update({
    where: { id: product.id },
    data: { status: "PUBLISHED", updatedAt: getNewDate(product.updatedAt) },
    select: detailsSelect,
  });
}

const isTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

// A combo has a price of its own already. One from before this rule can keep its discount or lose it
const noDiscount = () => new ConflictError("DISCOUNT_NOT_ALLOWED", "A combo can't have a discount");

// A draft, unless the admin asked to publish it in the same step. Then it's both or nothing
export async function createProduct(
  actor: AuditActor,
  { kind, basePrice, confirmedPrice, categoryId, variants, extraIds, comboItems, comboTotal, displayOrder: place, ...data }: NewProduct,
  { isPublished = false } = {},
): Promise<AdminProductDetails> {
  if (kind === "COMBO" && data.discountPercent !== null) throw noDiscount();
  // Checkout refuses a slug over 100 characters, so leave room for the random part
  const name = toSlug(data.nameEn ?? "").slice(0, 91).replace(/-$/, "");
  const { price, priceVerified } = hasOwnPrice(kind)
    ? getNewPrice({ price: null, priceVerified: false }, { price: basePrice, confirmedPrice })
    : { price: null, priceVerified: false };

  const save = (slug: string) =>
    prisma.$transaction(async (tx) => {
      await lockProducts(tx);
      await checkCategory(tx, categoryId, kind === "COMBO");
      const { id } = await tx.product.create({
        data: {
          ...data,
          ...kindFields[kind],
          categoryId,
          slug,
          sku: `PRD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          basePrice: price,
          priceVerified,
        },
        select: { id: true },
      });
      await saveOptions(tx, { id, kind, linkedIds: [], isPublished }, { variants, extraIds, comboItems });
      await placeProduct(tx, id, categoryId, place);

      const product = await tx.product.findUniqueOrThrow({ where: { id }, select: detailsSelect });
      checkDiscountedPrices(product);
      if (comboTotal !== undefined && kind === "COMBO") checkComboTotal(product.comboItems, comboTotal);
      const created = isPublished ? await publish(tx, product) : product;
      await saveProductEvent(tx, actor, "CREATED", null, created);
      return toDetails(tx, created);
    }, longTransaction);
  const saveWithCode = () => save(`${name || "product"}-${crypto.randomUUID().slice(0, 8)}`);

  // The database decides if a slug or a SKU is taken. Checking first would miss two saves at once
  const tryAgain = (error: unknown) => {
    if (isTaken(error)) return saveWithCode();
    throw error;
  };
  return (name ? save(name) : saveWithCode()).catch(tryAgain).catch(tryAgain);
}

// Choices, extras and combo items that aren't sent stay as they are
async function saveOptions(
  tx: Transaction,
  product: { id: string; kind: ProductKind; linkedIds: string[]; isPublished: boolean },
  { variants, archivedVariantIds, extraIds, comboItems }: Pick<ProductChanges, "variants" | "archivedVariantIds" | "extraIds" | "comboItems">,
) {
  const { id, kind, linkedIds, isPublished } = product;
  if (variants?.length && hasOwnPrice(kind)) {
    throw new ConflictError("CHOICES_CHANGED", "This type of product has no choices");
  }
  if (variants || archivedVariantIds?.length) {
    await saveChoices(tx, id, variants ?? [], archivedVariantIds ?? [], isPublished);
  }
  if (extraIds) await saveExtras(tx, id, extraIds, linkedIds, kind === "ADDON");
  if (comboItems?.length && kind !== "COMBO") {
    throw new ConflictError("PRODUCT_KIND_LOCKED", "This type of product has no items");
  }
  if (comboItems && kind === "COMBO") await saveComboItems(tx, id, comboItems, isPublished);
}

// The SKU and the slug never change, so old links and carts keep working
async function saveChanges(
  tx: Transaction,
  saved: DetailsRow,
  {
    kind,
    basePrice,
    confirmedPrice,
    categoryId,
    variants,
    archivedVariantIds,
    extraIds,
    comboItems,
    comboTotal,
    discountPercent,
    clearDiscountDates,
    displayOrder,
    ...data
  }: ProductChanges,
) {
  const { id } = saved;
  const oldKind = getKind(saved);
  // A form from before combos had a type of their own still calls them FIXED
  const newKind = oldKind === "COMBO" && kind === "FIXED" ? oldKind : (kind ?? oldKind);
  const isNewKind = newKind !== oldKind;

  if (isNewKind && (!canChangeKind(saved) || [oldKind, newKind].includes("COMBO"))) {
    throw new ConflictError("PRODUCT_KIND_LOCKED", "The type of this product can't change anymore");
  }
  // A product may stay in a category that was turned off, but not move into one
  const isMoving = categoryId !== undefined && categoryId !== saved.category.id;
  if (isMoving) await checkCategory(tx, categoryId, saved.comboItems.length > 0 || !!comboItems?.length);
  // In a new category it keeps its number, unless another one is sent
  const place = displayOrder ?? (isMoving ? (await getPlaces(tx, [saved])).get(id) : undefined);

  const isPublished = saved.status === "PUBLISHED";
  const linkedIds = saved.allowedExtras.map(({ extra }) => extra.id);
  await saveOptions(tx, { id, kind: newKind, linkedIds, isPublished }, { variants, archivedVariantIds, extraIds, comboItems });

  const isNewDiscount = discountPercent !== undefined && discountPercent !== saved.discountPercent;
  if (isNewDiscount && discountPercent !== null && newKind === "COMBO") throw noDiscount();
  // Old dates belong to the old discount, unless the new percent is for the same period
  const hasNewDates = clearDiscountDates || (isNewDiscount && (discountPercent === null || saved.discountPercent === null));

  // The price of another kind means something else, so its confirmation is gone
  const oldPrice = { price: saved.basePrice, priceVerified: saved.priceVerified && !isNewKind };
  const ownPrice = hasOwnPrice(newKind) && getNewPrice(oldPrice, { price: basePrice, confirmedPrice });

  const product = await tx.product.update({
    where: { id },
    data: {
      ...data,
      ...(isNewKind && kindFields[newKind]),
      ...(isNewKind && { basePrice: null, priceVerified: false }),
      ...(ownPrice && { basePrice: ownPrice.price, priceVerified: ownPrice.priceVerified }),
      discountPercent,
      ...(hasNewDates && { discountStartsAt: null, discountEndsAt: null }),
      categoryId,
      updatedAt: getNewDate(saved.updatedAt),
    },
    select: detailsSelect,
  });

  // Customers would see it with nothing to pick. An old product that is already like this can still be edited
  const isNewProblem = getOffers(saved).length > 0 || !saved.isAvailable;
  if (isPublished && product.isAvailable && getOffers(product).length === 0 && isNewProblem) {
    throw new ConflictError("PRODUCT_NEEDS_CHOICE", "A product on sale needs a choice on sale");
  }
  if (isNewDiscount || basePrice !== undefined || variants) checkDiscountedPrices(product);
  if (newKind === "COMBO") {
    if (isPublished && comboItems) checkComboSize(product.comboItems);
    // Turning it on is a promise that all of it can be sold
    if (isPublished && product.isAvailable && !saved.isAvailable) checkComboComponents(product.comboItems);
    if (comboTotal !== undefined) checkComboTotal(product.comboItems, comboTotal);
  }
  if (place !== undefined) await placeProduct(tx, id, product.category.id, place);
  return product;
}

export async function updateProduct(
  actor: AuditActor,
  id: string,
  { updatedAt, ...changes }: ProductChanges & { updatedAt: Date },
): Promise<AdminProductDetails> {
  return prisma.$transaction(async (tx) => {
    const saved = await openProduct(tx, id, updatedAt);
    await saveChanges(tx, saved, changes);
    return closeProduct(tx, saved, actor, "UPDATED");
  }, longTransaction);
}

export async function verifyProductPrice(
  actor: AuditActor,
  id: string,
  updatedAt: Date,
): Promise<AdminProductDetails> {
  return prisma.$transaction(async (tx) => {
    const saved = await openProduct(tx, id, updatedAt);
    if (!hasAllPrices(saved)) {
      throw new ConflictError("PRODUCT_PRICE_MISSING", "There is no price to confirm");
    }
    const hasChoices = saved.pricingType === "VARIANT";
    if (hasChoices) {
      await tx.productVariant.updateMany({
        where: { productId: id, archivedAt: null, isAvailable: true },
        data: { priceVerified: true },
      });
    }
    const data = { ...(!hasChoices && { priceVerified: true }), updatedAt: getNewDate(saved.updatedAt) };
    await tx.product.update({ where: { id }, data });
    return closeProduct(tx, saved, actor, "PRICE_CONFIRMED");
  }, longTransaction);
}

// With changes, saving them and publishing are one step. A product that is already published only saves them,
// so an old price nobody confirmed doesn't block an edit that has nothing to do with it
export async function publishProduct(
  actor: AuditActor,
  id: string,
  updatedAt: Date,
  changes?: ProductChanges,
): Promise<AdminProductDetails> {
  return prisma.$transaction(async (tx) => {
    const saved = await openProduct(tx, id, updatedAt);
    const product = changes ? await saveChanges(tx, saved, changes) : saved;
    if (!changes || product.status !== "PUBLISHED") await publish(tx, product);
    return closeProduct(tx, saved, actor, saved.status === "PUBLISHED" ? "UPDATED" : "PUBLISHED");
  }, longTransaction);
}

// Nothing is deleted. Orders keep their own copy, and products that offer it as an extra stop showing it
export async function archiveProduct(
  actor: AuditActor,
  id: string,
  updatedAt: Date,
): Promise<AdminProductDetails> {
  return prisma.$transaction(async (tx) => {
    const saved = await openProduct(tx, id, updatedAt);
    const combo = await tx.comboItem.findFirst({
      where: { productId: id, combo: { status: { not: "ARCHIVED" } } },
      select: { id: true },
    });
    if (combo) throw new ConflictError("PRODUCT_IN_COMBO", "A combo still has this product");

    const data = { status: "ARCHIVED", updatedAt: getNewDate(saved.updatedAt) } as const;
    await tx.product.update({ where: { id }, data });
    return closeProduct(tx, saved, actor, "ARCHIVED");
  }, longTransaction);
}
