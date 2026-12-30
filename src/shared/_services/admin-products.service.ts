import "server-only";

import { getPagination } from "@/features/admin-orders/_utils/pagination.utils";
import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { hasOwnPrice, type AdminProductsQuery, type NewProduct, type ProductChanges } from "../_schemas/admin-products.schema";
import type { AdminProduct, AdminProductsPage, ProductKind } from "../_types/admin-products.types";
import { toSlug } from "../_utils/category-slug.utils";
import { ConflictError, ServiceError } from "../_utils/service-error.utils";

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
  category: { select: { id: true, nameAr: true, nameEn: true, isActive: true } },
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
  displayOrder: true,
  updatedAt: true,
  // The archived choices are counted too, they still belong to the product
  _count: { select: { variants: true, comboItems: true, inCombos: true, allowedExtras: true, extraFor: true } },
} satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

const kindFields = {
  SANDWICH: { pricingType: "VARIANT", variantType: "BREAD", isAddon: false },
  PLATE: { pricingType: "VARIANT", variantType: "SIZE", isAddon: false },
  OTHER: { pricingType: "VARIANT", variantType: "OTHER", isAddon: false },
  FIXED: { pricingType: "FIXED", variantType: null, isAddon: false },
  ADDON: { pricingType: "FIXED", variantType: null, isAddon: true },
  WEIGHT: { pricingType: "WEIGHT", variantType: null, isAddon: false },
} satisfies Record<ProductKind, Partial<Prisma.ProductUncheckedCreateInput>>;

function getKind({ pricingType, variantType, isAddon }: ProductRow): ProductKind {
  if (pricingType === "WEIGHT") return "WEIGHT";
  if (pricingType === "FIXED") return isAddon ? "ADDON" : "FIXED";
  if (variantType === "BREAD") return "SANDWICH";
  return variantType === "SIZE" ? "PLATE" : "OTHER";
}

const canChangeKind = ({ status, _count }: ProductRow) =>
  status === "DRAFT" && Object.values(_count).every((count) => count === 0);

function toAdminProduct(row: ProductRow): AdminProduct {
  const { _count, basePrice, variants, updatedAt, ...product } = row;
  return {
    ...product,
    kind: getKind(row),
    basePrice: basePrice?.toFixed(2) ?? null,
    variants: variants.map((variant) => ({ ...variant, price: variant.price?.toFixed(2) ?? null })),
    canChangeKind: canChangeKind(row),
    extraForCount: _count.extraFor,
    updatedAt: updatedAt.toISOString(),
  };
}

// Check requireAdmin before calling any of these

// Archived products are not listed
export async function getAdminProducts(query: AdminProductsQuery): Promise<AdminProductsPage> {
  const { page, limit, search, categoryId, availability } = query;
  // % and _ mean "anything" to the database, but here they are normal characters
  const contains = { contains: search?.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } as const;
  const where: Prisma.ProductWhereInput = {
    status: { not: "ARCHIVED" },
    categoryId,
    ...(availability && { isAvailable: availability === "available" }),
    ...(search && { OR: [{ nameAr: contains }, { nameEn: contains }, { sku: contains }] }),
  };

  // Both see the same data, so the total always fits the rows
  const [total, rows] = await prisma.$transaction(
    [
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        // The order of the customer menu
        orderBy: [{ category: { displayOrder: "asc" } }, { displayOrder: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: productSelect,
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return { data: rows.map(toAdminProduct), pagination: getPagination(page, limit, total) };
}

export async function getAdminProduct(id: string): Promise<AdminProduct> {
  const product = await prisma.product.findUnique({ where: { id }, select: productSelect });
  if (!product) throw new ServiceError("not-found", "Product not found");
  return toAdminProduct(product);
}

// Locked until the product is saved, so the category can't be turned off in between
async function checkCategory(tx: Transaction, id: string) {
  const [category] = await tx.$queryRaw<{ isActive: boolean }[]>`
    SELECT "isActive" FROM "Category" WHERE "id" = ${id} FOR SHARE`;
  if (!category?.isActive) {
    throw new ConflictError("CATEGORY_UNAVAILABLE", "This category can't take products now");
  }
}

// Starts every change: other changes wait, and an old copy is refused
async function openProduct(tx: Transaction, id: string, updatedAt: Date) {
  await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${id} FOR UPDATE`;
  const product = await tx.product.findUnique({ where: { id }, select: productSelect });
  if (!product) throw new ServiceError("not-found", "Product not found");
  if (product.status === "ARCHIVED") throw new ConflictError("PRODUCT_ARCHIVED", "Product is archived");
  if (product.updatedAt.getTime() !== updatedAt.getTime()) {
    throw new ConflictError("PRODUCT_CHANGED", "Product was changed by someone else");
  }
  return product;
}

const isTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

// Always a draft with an unconfirmed price
export async function createProduct({ kind, basePrice, categoryId, ...data }: NewProduct): Promise<AdminProduct> {
  // Checkout refuses a slug over 100 characters, so leave room for the random part
  const name = toSlug(data.nameEn ?? "").slice(0, 91).replace(/-$/, "");

  const save = (slug: string) =>
    prisma.$transaction(async (tx) => {
      await checkCategory(tx, categoryId);
      return tx.product.create({
        data: {
          ...data,
          ...kindFields[kind],
          categoryId,
          slug,
          sku: `PRD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          basePrice: hasOwnPrice(kind) ? basePrice : null,
        },
        select: productSelect,
      });
    });
  const saveWithCode = () => save(`${name || "product"}-${crypto.randomUUID().slice(0, 8)}`);

  // The database decides if a slug or a SKU is taken. Checking first would miss two saves at once
  const tryAgain = (error: unknown) => {
    if (isTaken(error)) return saveWithCode();
    throw error;
  };
  return toAdminProduct(await (name ? save(name) : saveWithCode()).catch(tryAgain).catch(tryAgain));
}

// The SKU and the slug never change, so old links and carts keep working
export async function updateProduct(
  id: string,
  { updatedAt, kind, basePrice, categoryId, ...data }: ProductChanges,
): Promise<AdminProduct> {
  return prisma.$transaction(async (tx) => {
    const saved = await openProduct(tx, id, updatedAt);
    const newKind = kind ?? getKind(saved);
    const isNewKind = newKind !== getKind(saved);

    if (isNewKind && !canChangeKind(saved)) {
      throw new ConflictError("PRODUCT_KIND_LOCKED", "The type of this product can't change anymore");
    }
    // A product may stay in a category that was turned off, but not move into one
    if (categoryId && categoryId !== saved.category.id) await checkCategory(tx, categoryId);

    const price = hasOwnPrice(newKind) ? basePrice : isNewKind ? null : undefined;
    const isNewPrice =
      isNewKind || (price !== undefined && (price === null ? saved.basePrice !== null : !saved.basePrice?.equals(price)));

    const product = await tx.product.update({
      where: { id },
      data: {
        ...data,
        ...(isNewKind && kindFields[newKind]),
        categoryId,
        basePrice: price,
        // Someone has to confirm the new price first
        ...(isNewPrice && { priceVerified: false }),
      },
      select: productSelect,
    });
    return toAdminProduct(product);
  });
}

// Zero is not a price here. Products with choices are confirmed choice by choice
const isPriceReady = ({ pricingType, basePrice }: ProductRow) =>
  pricingType !== "VARIANT" && basePrice !== null && basePrice.gt(0);

export async function verifyProductPrice(id: string, updatedAt: Date): Promise<AdminProduct> {
  return prisma.$transaction(async (tx) => {
    const product = await openProduct(tx, id, updatedAt);
    if (!isPriceReady(product)) {
      throw new ConflictError("PRODUCT_PRICE_MISSING", "There is no price to confirm");
    }
    const data = { priceVerified: true };
    return toAdminProduct(await tx.product.update({ where: { id }, data, select: productSelect }));
  });
}

export async function publishProduct(id: string, updatedAt: Date): Promise<AdminProduct> {
  return prisma.$transaction(async (tx) => {
    const product = await openProduct(tx, id, updatedAt);
    if (!isPriceReady(product) || !product.priceVerified) {
      throw new ConflictError("PRODUCT_NOT_READY", "The price has to be confirmed first");
    }
    await checkCategory(tx, product.category.id);
    const data = { status: "PUBLISHED" } as const;
    return toAdminProduct(await tx.product.update({ where: { id }, data, select: productSelect }));
  });
}

// Nothing is deleted. Orders keep their own copy, and products that offer it as an extra stop showing it
export async function archiveProduct(id: string, updatedAt: Date): Promise<AdminProduct> {
  return prisma.$transaction(async (tx) => {
    await openProduct(tx, id, updatedAt);
    const combo = await tx.comboItem.findFirst({
      where: { productId: id, combo: { status: { not: "ARCHIVED" } } },
      select: { id: true },
    });
    if (combo) throw new ConflictError("PRODUCT_IN_COMBO", "A combo still has this product");

    const data = { status: "ARCHIVED" } as const;
    return toAdminProduct(await tx.product.update({ where: { id }, data, select: productSelect }));
  });
}
