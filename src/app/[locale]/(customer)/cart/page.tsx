import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getProducts } from "../products/_services/product.service";
import { CartContent } from "./_components/cart-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CartPage");
  return { title: t("metaTitle") };
}

export default async function CartPage() {
  return <CartContent products={await getProducts()} />;
}
