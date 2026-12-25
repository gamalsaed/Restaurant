import { categories, products } from "../products/_services/product.service";
import { Hero } from "./_components/hero";
import { MenuSection } from "./_components/menu-section";

export default function Home() {
  return (
    <>
      <Hero />
      <MenuSection products={products} categories={categories} />
    </>
  );
}
