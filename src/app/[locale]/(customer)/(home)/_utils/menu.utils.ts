import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";

// People type "كبده" for "كبدة" and "الحواوشى" for "حواوشي", so treat them as the same
function normalize(text: string) {
    return text
        .toLowerCase()
        .replace(/[\u064B-\u0652\u0640]/g, "") // tashkeel and tatweel
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي");
}

function matchesSearch(product: Product, search: string) {
    const text = normalize(
        [product.nameAr, product.nameEn, product.descriptionAr, product.descriptionEn].join(" "),
    );
    const words = normalize(search).split(/\s+/).filter(Boolean);

    return words.every((word) => text.includes(word.replace(/^ال(?=..)/, "")));
}

// Category null means the whole menu
export function filterProducts(products: Product[], category: string | null, search: string) {
    return products.filter(
        (product) =>
            (category === null || product.category.slug === category) &&
            matchesSearch(product, search),
    );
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

    return { price, label };
}
