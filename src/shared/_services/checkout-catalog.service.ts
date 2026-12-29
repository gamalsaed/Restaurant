import "server-only";

import {
  categories,
  getProducts,
} from "@/app/[locale]/(customer)/products/_services/product.service";
import type { CheckoutProduct } from "../_types/checkout.types";
import { CheckoutError } from "../_utils/service-error.utils";

// The only place where checkout reads the menu.
// Replace it when products come from the database, the rules and prices stay the same
export async function getCheckoutProducts(slugs: string[]): Promise<CheckoutProduct[]> {
  // The sample prices are made up, so nobody can be charged with them on the real site
  if (process.env.NODE_ENV === "production") throw new CheckoutError("CATALOG_NOT_READY");

  const products = await getProducts();
  return products
    .filter(({ slug }) => slugs.includes(slug))
    .map((product) => ({
      ...product,
      // The sample menu has no database ids, and doesn't say if a product or an extra is available
      productId: null,
      isAvailable: null,
      categoryNameAr:
        categories.find(({ slug }) => slug === product.category.slug)?.nameAr ?? null,
      variants: product.variants.map((variant) => ({ ...variant, variantId: null })),
      extras: product.extras.map((extra) => ({ ...extra, productId: null, isAvailable: null })),
    }));
}
