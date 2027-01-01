import { getLocale, getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import { ProductCard } from "@/app/[locale]/(customer)/_components/product-card";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { HomeImage, HomeSectionName, LocalizedText } from "@/shared/_types/home-content.types";
import { getTargetHref } from "@/shared/_utils/home-content.utils";
import { isProductImage } from "@/shared/_utils/product-image.utils";
import { Hero } from "@/shared/components/home/hero";
import { cn } from "cn";
import { CartBar } from "../cart/_components/cart-bar";
import { ProductOverlay } from "../products/_components/product-overlay";
import { getMenu } from "../products/_services/product.service";
import { EmptyMenu } from "../menu/_components/empty-menu";
import { CategoryLinks } from "./_components/category-links";
import { ComboCard } from "./_components/combo-card";
import { DiscountsSection } from "./_components/discounts-section";
import { HomeBanners } from "./_components/home-banners";
import { HomeSection } from "./_components/home-section";
import { getHomeContent } from "./_services/home.service";

export default async function Home() {
  const t = await getTranslations("HomePage");
  const locale = (await getLocale()) === "en" ? "en" : "ar";
  const [{ products, categories }, home] = await Promise.all([getMenu(), getHomeContent()]);

  const pick = (text: LocalizedText) => text[locale];
  const getImage = (image: HomeImage | null) =>
    image && isProductImage(image.url) ? { url: image.url, alt: pick(image.alt) } : undefined;

  const { hero } = home;
  // A banner for something customers can't open now is left out
  const banners = home.banners.flatMap(({ id, title, text, image, target }) => {
    const href = getTargetHref(target, { products, categories });
    return href ? [{ id, title: pick(title), text: pick(text), image: getImage(image), href }] : [];
  });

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

  // The owner picks the order, and which of them show
  const sections: Record<HomeSectionName, ReactNode> = {
    banners: banners.length > 0 && <HomeBanners banners={banners} />,
    combos: combos.length > 0 && (
      <HomeSection title={t("combos.title")}>
        <ul className={cn("grid gap-3 md:gap-4", combos.length > 1 && "lg:grid-cols-2")}>
          {combos.map((product) => (
            <li key={product.slug}>
              <ComboCard product={product} />
            </li>
          ))}
        </ul>
      </HomeSection>
    ),
    discounts: <DiscountsSection products={discounts} />,
    categories: (
      <HomeSection title={t("categories")} isCentered>
        <CategoryLinks />
      </HomeSection>
    ),
    featured: featured.length > 0 && (
      <HomeSection
        title={t("featured")}
        action={
          <Link href="/menu" className={buttonVariants({ variant: "link", className: "font-extrabold max-sm:hidden" })}>
            {t("fullMenu")}
          </Link>
        }
      >
        <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4">
          {featured.map((product) => (
            <li key={product.slug}>
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
        <div className="sm:hidden">{fullMenuLink}</div>
      </HomeSection>
    ),
  };
  const hasFeatured = featured.length > 0 && home.sections.includes("featured");

  return (
    <>
      <Hero
        eyebrow={hero ? pick(hero.eyebrow) : t("hero.eyebrow")}
        title={hero ? pick(hero.title) : t("hero.title")}
        description={hero ? pick(hero.description) : t("hero.description")}
        buttonText={t("hero.orderNow")}
        image={getImage(hero?.image ?? null)}
        fallback={{ url: "/images/hero.jpg", alt: t("hero.imageAlt") }}
        href={(hero && getTargetHref(hero.target, { products, categories })) ?? "/menu"}
      />

      <div className="flex flex-col gap-9 px-4 pt-3 pb-8 md:gap-14 md:px-7 md:pb-14 xl:px-14">
        {products.length === 0 ? (
          <EmptyMenu heading="h2" />
        ) : (
          <>
            {home.sections.map((name) => (
              <Fragment key={name}>{sections[name]}</Fragment>
            ))}
            {!hasFeatured && fullMenuLink}
          </>
        )}
      </div>

      <ProductOverlay products={products} categories={categories} />
      {products.length > 0 && <CartBar products={products} />}
    </>
  );
}
