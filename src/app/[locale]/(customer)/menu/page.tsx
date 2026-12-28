import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductOverlay } from "../products/_components/product-overlay";
import { categories, getProducts } from "../products/_services/product.service";
import { MenuSection } from "./_components/menu-section";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("MenuPage");
    return { title: t("metaTitle"), description: t("description") };
}

export default async function MenuPage() {
    const products = await getProducts();

    return (
        <>
            <MenuSection products={products} categories={categories} />
            <ProductOverlay products={products} categories={categories} />
        </>
    );
}
