import type { DiscountedProduct, Product } from "../_types/product.types";

// Rounded to a whole pound, the menu has no piasters
export function applyDiscount(price: number, discountPercent: number | null) {
    return Math.round((price * (100 - (discountPercent ?? 0))) / 100);
}

// No start date means it already started, no end date means it never ends
export function getDiscountStatus(
    discountStartsAt: Date | null,
    discountEndsAt: Date | null,
    now: number,
) {
    if (discountStartsAt && discountStartsAt.getTime() > now) return "UPCOMING";

    if (discountEndsAt && discountEndsAt.getTime() <= now) return "EXPIRED";

    return "ACTIVE";
}

// Keeps the discount only if it's on at this time
export function checkDiscount(product: Product, now: number): DiscountedProduct {
    const { discountPercent, discountStartsAt, discountEndsAt } = product;
    const status = getDiscountStatus(discountStartsAt, discountEndsAt, now);

    return {
        ...product,
        discountPercent: status === "ACTIVE" ? discountPercent : null,
        upcomingDiscountPercent: status === "UPCOMING" ? discountPercent : null,
    };
}

// Every time a discount starts or ends, the closest first
export function getDiscountChanges(products: Product[]) {
    return products
        .filter(({ discountPercent }) => discountPercent !== null)
        .flatMap(({ discountStartsAt, discountEndsAt }) => [discountStartsAt, discountEndsAt])
        .flatMap((date) => (date ? [date.getTime()] : []))
        .sort((a, b) => a - b);
}

// The price on the product card, null when it isn't confirmed yet
export function getCardPrice(product: DiscountedProduct) {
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
        // The price once the upcoming discount starts
        upcomingPrice:
            price === null || product.upcomingDiscountPercent === null
                ? null
                : applyDiscount(price, product.upcomingDiscountPercent),
        label,
    };
}
