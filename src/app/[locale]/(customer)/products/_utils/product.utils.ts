import type { Product } from "../_types/product.types";

// Rounded to a whole pound, the menu has no piasters
export function applyDiscount(price: number, discountPercent: number | null) {
    return Math.round((price * (100 - (discountPercent ?? 0))) / 100);
}

// No start date means it already started, no end date means it never ends
export function getDiscountStatus(
    discountStartsAt: Date | null,
    discountEndsAt: Date | null,
) {
    const now = Date.now();

    if (discountStartsAt && discountStartsAt.getTime() > now) return "UPCOMING";

    if (discountEndsAt && discountEndsAt.getTime() <= now) return "EXPIRED";

    return "ACTIVE";
}

// The price on the product card, null when it isn't confirmed yet
export function getCardPrice(product: Product) {
    let price = product.priceVerified ? product.basePrice : null;
    let label: "price" | "pricePerKilo" | "priceFrom" =
        product.pricingType === "WEIGHT" ? "pricePerKilo" : "price";

    // These products have no price of their own, so show the cheapest choice
    if (product.pricingType === "VARIANT") {
        const prices = product.variants.flatMap((variant) =>
            variant.isAvailable && variant.priceVerified && variant.price !== null ? [variant.price] : [],
        );
        price = prices.length > 0 ? Math.min(...prices) : null;
        if (new Set(prices).size > 1) label = "priceFrom";
    }

    return {
        price: price === null ? null : applyDiscount(price, product.discountPercent),
        // Only set when there is a discount
        oldPrice: product.discountPercent === null ? null : price,
        label,
    };
}
