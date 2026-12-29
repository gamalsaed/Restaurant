import { notFound } from "next/navigation";
import { getCategories, getProducts } from "@/app/[locale]/(customer)/products/_services/product.service";
import type { ProductDetailsProps } from "@/app/[locale]/(customer)/products/_types/product.types";
import { ProductCustomizer } from "./product-customizer";

export async function ProductDetails({ slug }: ProductDetailsProps) {
    const products = await getProducts();
    const categories = await getCategories();
    const product = products.find((product) => product.slug === slug);
    if (!product) notFound();

    const category = categories.find(({ slug }) => slug === product.category.slug);

    return <ProductCustomizer product={product} products={products} category={category} />;
}
