import {
  applyDiscount,
  getDiscountStatus,
  supportedWeights,
} from "@/app/[locale]/(customer)/products/_utils/product.utils";
import type { CheckoutInputItem } from "../_schemas/checkout.schema";
import type { CheckoutItem, CheckoutPrices, CheckoutProduct } from "../_types/checkout.types";
import { CheckoutError, type CheckoutErrorCode } from "./service-error.utils";

// Prices are added up in piasters. Whole numbers don't have the 0.1 + 0.2 problem

// The most a Decimal(12, 2) column can hold
const maxPiasters = 999_999_999_999;

const toMoney = (piasters: number) => (piasters / 100).toFixed(2);

// Null when it isn't a price we could save
function toPiasters(price: number | null) {
  if (price === null || !(price >= 0) || Number(price.toFixed(2)) !== price) return null;
  const piasters = Math.round(price * 100);
  return piasters <= maxPiasters ? piasters : null;
}

function getDiscountPercent(product: CheckoutProduct, now: number) {
  const { discountPercent, discountStartsAt, discountEndsAt } = product;
  const isOn = getDiscountStatus(discountStartsAt, discountEndsAt, now) === "ACTIVE";
  return isOn ? discountPercent : null;
}

function priceItem(
  item: CheckoutInputItem,
  product: CheckoutProduct | undefined,
  now: number,
  itemIndex: number,
): { item: CheckoutItem; linePiasters: number } {
  const problem = (code: CheckoutErrorCode) => new CheckoutError(code, itemIndex);
  const { variantId, weightGrams, extraSlugs, customerNotes, quantity } = item;

  if (!product) throw problem("PRODUCT_NOT_FOUND");
  const { categoryNameAr } = product;
  if (product.isAvailable === false || categoryNameAr === null) throw problem("PRODUCT_UNAVAILABLE");

  const isWeightValid =
    product.pricingType === "WEIGHT"
      ? supportedWeights.some((grams) => grams === weightGrams)
      : weightGrams === null;
  if (!isWeightValid) throw problem("INVALID_WEIGHT");

  const variant = product.variants.find(({ id }) => id === variantId);
  const isVariantValid = product.pricingType === "VARIANT" ? !!variant : variantId === null;
  if (!isVariantValid) throw problem("INVALID_VARIANT");
  if (variant && !variant.isAvailable) throw problem("VARIANT_UNAVAILABLE");

  const { price, priceVerified } = variant ?? {
    price: product.basePrice,
    priceVerified: product.priceVerified,
  };
  const discountPercent = getDiscountPercent(product, now);
  const isDiscountValid =
    discountPercent === null ||
    (Number.isInteger(discountPercent) && discountPercent >= 0 && discountPercent <= 100);
  if (!priceVerified || price === null || toPiasters(price) === null || !isDiscountValid) {
    throw problem("PRODUCT_PRICE_UNVERIFIED");
  }

  // The menu's own function, so the customer pays the price they saw
  const unitPiasters = toPiasters(applyDiscount(price, discountPercent));
  if (unitPiasters === null) throw problem("INVALID_CHECKOUT_TOTAL");

  const extras = extraSlugs.map((slug) => {
    const extra = product.extras.find((allowed) => allowed.slug === slug);
    if (!extra || extra.isAvailable === false) throw problem("INVALID_EXTRA");
    const piasters = toPiasters(extra.price);
    if (piasters === null) throw problem("PRODUCT_PRICE_UNVERIFIED");
    return { extra, piasters };
  });

  // Always whole with today's weights. Other weights would round each piece to a piaster
  const foodPiasters = Math.round((unitPiasters * (weightGrams ?? 1000)) / 1000);
  const extrasPiasters = extras.reduce((sum, { piasters }) => sum + piasters, 0);
  const linePiasters = (foodPiasters + extrasPiasters) * quantity;
  if (linePiasters > maxPiasters) throw problem("INVALID_CHECKOUT_TOTAL");

  return {
    linePiasters,
    item: {
      productId: product.productId,
      productSlug: product.slug,
      productNameAr: product.nameAr,
      productNameEn: product.nameEn,
      categoryNameAr,
      variantId: variant?.variantId ?? null,
      variantNameAr: variant?.nameAr ?? null,
      variantNameEn: variant?.nameEn ?? null,
      quantity,
      weightGrams,
      customerNotes,
      unitPrice: toMoney(unitPiasters),
      lineTotal: toMoney(linePiasters),
      extras: extras.map(({ extra, piasters }) => ({
        extraProductId: extra.productId,
        slug: extra.slug,
        nameAr: extra.nameAr,
        nameEn: extra.nameEn,
        quantityPerItem: 1,
        unitPrice: toMoney(piasters),
      })),
    },
  };
}

// Throws on the first item with a problem. Leaving it out would charge for a different order
export function priceCheckout(
  items: CheckoutInputItem[],
  products: CheckoutProduct[],
  deliveryFee: number,
  now: number,
): CheckoutPrices {
  const lines = items.map((item, index) =>
    priceItem(item, products.find(({ slug }) => slug === item.productSlug), now, index),
  );

  const subtotal = lines.reduce((sum, { linePiasters }) => sum + linePiasters, 0);
  const deliveryPiasters = toPiasters(deliveryFee);
  if (deliveryPiasters === null || subtotal + deliveryPiasters > maxPiasters) {
    throw new CheckoutError("INVALID_CHECKOUT_TOTAL");
  }

  return {
    items: lines.map(({ item }) => item),
    subtotal: toMoney(subtotal),
    deliveryFee: toMoney(deliveryPiasters),
    total: toMoney(subtotal + deliveryPiasters),
  };
}
