import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { categoryOrder } from "./admin-categories.service";
import { comboItemsSelect, getMissingComponents } from "./product-combo.service";

const categorySelect = { slug: true, nameAr: true, nameEn: true } satisfies Prisma.CategorySelect;

const productSelect = {
  id: true,
  slug: true,
  nameAr: true,
  nameEn: true,
  descriptionAr: true,
  descriptionEn: true,
  imageUrl: true,
  pricingType: true,
  variantType: true,
  basePrice: true,
  priceVerified: true,
  status: true,
  isAvailable: true,
  isFeatured: true,
  comboStop: true,
  comboItems: comboItemsSelect,
  discountPercent: true,
  discountStartsAt: true,
  discountEndsAt: true,
  category: { select: { ...categorySelect, isActive: true } },
  // Archived choices are gone for good
  variants: {
    where: { archivedAt: null },
    orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
    select: {
      id: true,
      nameAr: true,
      nameEn: true,
      price: true,
      priceVerified: true,
      isAvailable: true,
    },
  },
  allowedExtras: {
    orderBy: [{ displayOrder: "asc" }, { extraId: "asc" }],
    select: {
      extra: {
        select: {
          id: true,
          slug: true,
          nameAr: true,
          nameEn: true,
          pricingType: true,
          basePrice: true,
          priceVerified: true,
          status: true,
          isAvailable: true,
          isAddon: true,
          category: { select: { isActive: true } },
        },
      },
    },
  },
} satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

function toMenuProduct({
  basePrice,
  status,
  isAvailable,
  variants,
  allowedExtras,
  comboStop,
  comboItems,
  ...product
}: ProductRow) {
  return {
    ...product,
    basePrice: basePrice?.toNumber() ?? null,
    // A stopped combo waits for an admin. One with a missing item is refused even if nothing stopped it yet
    isAvailable:
      status === "PUBLISHED" && isAvailable && !comboStop && getMissingComponents(comboItems).length === 0,
    comboItems: comboItems.map(({ quantity, product: { nameAr, nameEn, ...item }, variant, variantId }) => ({
      nameAr,
      nameEn,
      variantNameAr: variant?.nameAr ?? null,
      variantNameEn: variant?.nameEn ?? null,
      quantity,
      // Before the discount of its own
      price: (item.variants.find(({ id }) => id === variantId)?.price ?? item.basePrice)?.toNumber() ?? null,
      discountPercent: item.discountPercent,
      discountStartsAt: item.discountStartsAt,
      discountEndsAt: item.discountEndsAt,
    })),
    // Only these are priced by choice, checkout refuses a choice on the others
    variants:
      product.pricingType === "VARIANT"
        ? variants.map(({ price, ...variant }) => ({ ...variant, price: price?.toNumber() ?? null }))
        : [],
    extras: allowedExtras.map(({ extra }) => ({
      productId: extra.id,
      slug: extra.slug,
      nameAr: extra.nameAr,
      nameEn: extra.nameEn,
      price: extra.priceVerified ? (extra.basePrice?.toNumber() ?? null) : null,
      // An extra is a whole product of its own, so it has to be on sale too
      isAvailable:
        extra.isAddon &&
        extra.pricingType === "FIXED" &&
        extra.status === "PUBLISHED" &&
        extra.isAvailable &&
        extra.category.isActive,
    })),
  };
}

export async function findMenuProducts(
  where: Prisma.ProductWhereInput,
  db: Prisma.TransactionClient = prisma,
) {
  const rows = await db.product.findMany({
    where,
    orderBy: [{ category: { displayOrder: "asc" } }, { displayOrder: "asc" }, { id: "asc" }],
    select: productSelect,
  });
  return rows.map(toMenuProduct);
}

export function findMenuCategories() {
  return prisma.category.findMany({
    where: { isActive: true },
    orderBy: categoryOrder,
    select: categorySelect,
  });
}
