import type { DiscountedProduct, Product } from "../_types/product.types";

// In grams, the same unit the order saves. Checkout refuses any other weight
export const supportedWeights = [250, 500, 1000, 1500] as const;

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
        // The saving of a combo changes with the discounts of its items
        .flatMap((product) => [product, ...(product.comboItems ?? [])])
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

// What the items of the combo cost alone at this time, and how much less the combo is.
// Null when there is nothing true to say: a price is unknown, or the combo isn't cheaper
export function getComboSaving({ basePrice, discountPercent, comboItems = [] }: DiscountedProduct, now: number) {
    if (comboItems.length === 0 || basePrice === null) return null;

    let total = 0;
    for (const { price, quantity, discountPercent, discountStartsAt, discountEndsAt } of comboItems) {
        if (price === null) return null;
        const status = getDiscountStatus(discountStartsAt, discountEndsAt, now);
        total += applyDiscount(price, status === "ACTIVE" ? discountPercent : null) * quantity;
    }
    const saving = total - applyDiscount(basePrice, discountPercent);
    return saving > 0 ? { total, saving } : null;
}

// Opens the product over the current page. It's in the link, so the back button closes it
export function openProduct(slug: string, editKey?: string) {
    const params = new URLSearchParams(window.location.search);
    params.set("product", slug);
    if (editKey) params.set("edit", editKey);
    else params.delete("edit");
    window.history.pushState({ isProductOpen: true }, "", `?${params}`);
}

export function closeProduct() {
    // Go back only if we opened it, someone who came from a shared link would leave the site
    if (window.history.state?.isProductOpen) {
        window.history.back();
        return;
    }

    const params = new URLSearchParams(window.location.search);
    params.delete("product");
    params.delete("edit");
    window.history.replaceState(null, "", params.size > 0 ? `?${params}` : window.location.pathname);
}
