import "server-only";

import { sampleMenu } from "@/app/[locale]/(customer)/products/_services/product.service";
import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { CheckoutProduct } from "../_types/checkout.types";
import { CheckoutError } from "../_utils/service-error.utils";
import { findMenuProducts, hasDatabaseMenu } from "./menu.service";

// The only place where checkout and reorder read the menu. Never cached, so prices are today's.
// Pass a transaction as db to read it together with the order
export async function getCheckoutProducts(
  slugs: string[],
  db: Prisma.TransactionClient = prisma,
): Promise<CheckoutProduct[]> {
  if (await hasDatabaseMenu(db)) {
    // Ones that are off are read too, so the customer is told why they can't order them
    const products = await findMenuProducts({ slug: { in: slugs } }, db);
    return products.map(({ id, category, variants, ...product }) => ({
      ...product,
      productId: id,
      categoryNameAr: category.isActive ? category.nameAr : null,
      variants: variants.map((variant) => ({ ...variant, variantId: variant.id })),
    }));
  }

  // The sample prices are made up, so nobody can be charged with them on the real site
  if (process.env.NODE_ENV === "production") throw new CheckoutError("CATALOG_NOT_READY");

  const { products, categories } = sampleMenu;
  return products
    .filter(({ slug }) => slugs.includes(slug))
    .map((product) => ({
      ...product,
      productId: null,
      isAvailable: null,
      categoryNameAr: categories.find(({ slug }) => slug === product.category.slug)?.nameAr ?? null,
      variants: product.variants.map((variant) => ({ ...variant, variantId: null })),
      extras: product.extras.map((extra) => ({ ...extra, productId: null, isAvailable: null })),
    }));
}
