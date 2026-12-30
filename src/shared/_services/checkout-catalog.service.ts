import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { CheckoutProduct } from "../_types/checkout.types";
import { findMenuProducts } from "./menu.service";

// The only place where checkout and reorder read the menu. Never cached, so prices are today's.
// Pass a transaction as db to read it together with the order
export async function getCheckoutProducts(
  slugs: string[],
  db: Prisma.TransactionClient = prisma,
): Promise<CheckoutProduct[]> {
  // Ones that are off are read too, so the customer is told why they can't order them
  const products = await findMenuProducts({ slug: { in: slugs } }, db);
  return products.map(({ id, category, variants, ...product }) => ({
    ...product,
    productId: id,
    categoryNameAr: category.isActive ? category.nameAr : null,
    variants: variants.map((variant) => ({ ...variant, variantId: variant.id })),
  }));
}
