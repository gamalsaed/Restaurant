import { getTranslations } from "next-intl/server";
import { ProductCard } from "@/app/[locale]/(customer)/_components/product-card";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import { ProductOverlay } from "../products/_components/product-overlay";
import { getMenu } from "../products/_services/product.service";
import { EmptyMenu } from "../menu/_components/empty-menu";
import { CategoryLinks } from "./_components/category-links";
import { ComboCard } from "./_components/combo-card";
import { DiscountsSection } from "./_components/discounts-section";
import { Hero } from "./_components/hero";
import { HomeSection } from "./_components/home-section";

export default async function Home() {
  const t = await getTranslations("HomePage");
  const { products, categories } = await getMenu();

  const combos = products.filter(({ category }) => category.slug === "combos");
  const discounts = products.filter(
    ({ category, discountPercent }) => category.slug !== "combos" && discountPercent !== null,
  );
  const featured = products.filter(({ isFeatured }) => isFeatured);
  const fullMenuLink = (
    <Link href="/menu" className={cn(buttonVariants(), "mt-5 w-full sm:w-fit")}>
      {t("fullMenu")}
    </Link>
  );

  return (
    <>
      <Hero />

      <div className="flex flex-col gap-8 px-4 py-6 md:gap-12 md:px-7 md:py-10 xl:px-14">
        {products.length === 0 ? (
          <EmptyMenu heading="h2" />
        ) : (
          <>
            {combos.length > 0 && (
              <HomeSection title={t("combos.title")}>
                <ul className="grid gap-3 md:gap-4 lg:grid-cols-2">
                  {combos.map((product) => (
                    <li key={product.slug}>
                      <ComboCard product={product} />
                    </li>
                  ))}
                </ul>
              </HomeSection>
            )}

            <DiscountsSection products={discounts} />

            <HomeSection title={t("categories")}>
              <CategoryLinks />
            </HomeSection>

            {featured.length > 0 ? (
              <HomeSection title={t("featured")}>
                <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4">
                  {featured.map((product) => (
                    <li key={product.slug}>
                      <ProductCard product={product} />
                    </li>
                  ))}
                </ul>
                {fullMenuLink}
              </HomeSection>
            ) : (
              fullMenuLink
            )}
          </>
        )}
      </div>

      <ProductOverlay products={products} categories={categories} />
    </>
  );
}
