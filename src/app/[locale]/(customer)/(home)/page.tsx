import { useTranslations } from "next-intl";
import { Hero } from "./_components/hero";
import { ProductCard } from "./_components/product-card";
import type { Product } from "../_types/product.types";

// Sample data from the design, replace it once products come from the database
const featuredProducts: Product[] = [
  {
    slug: "kebda",
    nameAr: "كبدة",
    nameEn: "Alexandrian liver",
    descriptionAr: "كبدة إسكندراني مع فلفل وتتبيلة مصرية",
    descriptionEn: "Alexandrian-style liver with peppers",
    imageUrl: "/images/products/kebda.jpg",
    pricingType: "FIXED",
    priceVerified: false,
    basePrice: null,
  },
  {
    slug: "sogoq",
    nameAr: "سجق",
    nameEn: "Egyptian sausage",
    descriptionAr: "سجق مصري متشوح مع فلفل وبصل",
    descriptionEn: "Egyptian sausage with peppers and onion",
    imageUrl: "/images/products/sogoq.jpg",
    pricingType: "FIXED",
    priceVerified: false,
    basePrice: null,
  },
  {
    slug: "hawawshi",
    nameAr: "حواوشي",
    nameEn: "Hawawshi",
    descriptionAr: "عيش محمّص ومحشي لحمة متبّلة",
    descriptionEn: "Toasted bread with seasoned minced beef",
    imageUrl: "/images/products/hawawshi.jpg",
    pricingType: "FIXED",
    priceVerified: false,
    basePrice: null,
  },
];

export default function Home() {
  const t = useTranslations("HomePage");

  return (
    <>
      <Hero />
      <section id="menu" className="px-4 py-5.5 md:px-7 md:py-8 xl:px-14">
        <h2 className="text-[22px] leading-8 font-bold md:text-[27px] md:leading-9.75">
          {t("featured")}
        </h2>
        <ul className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4">
          {featuredProducts.map((product) => (
            <li key={product.slug}>
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
