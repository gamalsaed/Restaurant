import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { categories, getProducts } from "@/app/[locale]/(customer)/products/_services/product.service";
import type { ProductDetailsProps } from "@/app/[locale]/(customer)/products/_types/product.types";
import { ProductCustomizer } from "./product-customizer";

export async function ProductDetails({ slug }: ProductDetailsProps) {
    const products = await getProducts();
    const product = products.find((product) => product.slug === slug);
    if (!product) notFound();

    const isEnglish = (await getLocale()) === "en";

    const name = (isEnglish && product.nameEn) || product.nameAr;
    const description = (isEnglish && product.descriptionEn) || product.descriptionAr;
    const category = categories.find(({ slug }) => slug === product.category.slug);

    return (
        <ProductCustomizer product={product} products={products} category={category}>
            {category && (
                <p className="text-xs leading-4.25 font-bold text-primary">
                    {(isEnglish && category.nameEn) || category.nameAr}
                </p>
            )}
            <h1 className="mt-1.5 text-[28px] leading-10.25 font-bold md:text-[40px] md:leading-14.5">
                {name}
            </h1>
            <p className="mt-1.5 text-[15px] leading-5.5 text-muted-foreground">{description}</p>
        </ProductCustomizer>
    );
}
