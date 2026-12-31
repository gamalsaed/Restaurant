import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { findMenuCategories, findMenuProducts } from "@/shared/_services/menu.service";
import { isProductImage } from "@/shared/_utils/product-image.utils";
import type { Menu, Product } from "../_types/product.types";

// next/image only takes our own files and our own storage, any other address would break the whole page
const getImage = (url: string | null) => (url && (/^\/(?!\/)/.test(url) || isProductImage(url)) ? url : null);

async function getMenuProducts(isActive = true): Promise<Product[]> {
    const rows = await findMenuProducts({ status: "PUBLISHED", isAvailable: true, category: { isActive } });

    // The database can't tell that an item of a combo is missing, so that is checked here.
    // Field by field, because all of this reaches the browser
    return rows.filter((row) => row.isAvailable).map((row) => ({
        slug: row.slug,
        nameAr: row.nameAr,
        nameEn: row.nameEn,
        descriptionAr: row.descriptionAr,
        descriptionEn: row.descriptionEn,
        imageUrl: getImage(row.imageUrl),
        pricingType: row.pricingType,
        variantType: row.variantType,
        priceVerified: row.priceVerified,
        // A price nobody confirmed stays on the server
        basePrice: row.priceVerified ? row.basePrice : null,
        isFeatured: row.isFeatured,
        // 0% is no discount, don't show a badge for it
        discountPercent: row.discountPercent || null,
        discountStartsAt: row.discountStartsAt,
        discountEndsAt: row.discountEndsAt,
        category: { slug: row.category.slug },
        comboItems: row.comboItems,
        variants: row.variants.map((variant) => ({
            id: variant.id,
            nameAr: variant.nameAr,
            nameEn: variant.nameEn,
            price: variant.priceVerified ? variant.price : null,
            priceVerified: variant.priceVerified,
            isAvailable: variant.isAvailable,
            imageUrl: null,
        })),
        extras: row.extras.flatMap(({ slug, nameAr, nameEn, price, isAvailable }) =>
            isAvailable && price !== null ? [{ slug, nameAr, nameEn, price }] : [],
        ),
    }));
}

// What the customer sees. Checkout and reorder read the database again, without this cache
export async function getMenu(): Promise<Menu> {
    "use cache";
    cacheTag("categories");
    // Like "minutes", but a quiet site can't show a price older than five minutes
    cacheLife({ stale: 300, revalidate: 60, expire: 300 });

    const [products, categories] = await Promise.all([getMenuProducts(), findMenuCategories()]);
    const visible = new Set(products.map(({ category }) => category.slug));
    return { products, categories: categories.filter(({ slug }) => visible.has(slug)) };
}

export async function getCategories() {
    return (await getMenu()).categories;
}

// Only previously public products from disabled categories can label saved cart entries.
export async function getHiddenProducts() {
    "use cache";
    cacheTag("categories");
    cacheLife({ stale: 300, revalidate: 60, expire: 300 });
    return getMenuProducts(false);
}

export async function getProducts(): Promise<Product[]> {
    return (await getMenu()).products;
}

// Cached for about a minute, the browser moves it forward by itself
export async function getServerTime() {
    "use cache";
    cacheLife("minutes");

    return Date.now();
}
