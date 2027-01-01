import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CartBar } from "../cart/_components/cart-bar";
import { ProductOverlay } from "../products/_components/product-overlay";
import { getMenu } from "../products/_services/product.service";
import { EmptyMenu } from "./_components/empty-menu";
import { MenuSection } from "./_components/menu-section";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("MenuPage");
    return { title: t("metaTitle"), description: t("description") };
}

export default async function MenuPage() {
    const { products, categories } = await getMenu();

    return (
        <>
            {products.length === 0 ? (
                <div className="px-4 py-5.5 md:px-7 md:py-8 xl:px-14">
                    <EmptyMenu heading="h1" />
                </div>
            ) : (
                <MenuSection products={products} categories={categories} />
            )}
            <ProductOverlay products={products} categories={categories} />
            {products.length > 0 && <CartBar products={products} />}
        </>
    );
}
