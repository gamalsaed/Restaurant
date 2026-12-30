"use client";

import { SearchX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ProductCard } from "@/app/[locale]/(customer)/_components/product-card";
import { Button } from "@/components/ui/button";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@/components/ui/empty";
import type { MenuProps, MenuSectionProps } from "../_types/menu.types";
import { filterProducts } from "../_utils/menu.utils";
import { ProductFilters } from "./product-filters";

export function MenuSection(props: MenuSectionProps) {
    return (
        // The full menu shows right away, then the link is checked for a category
        <Suspense fallback={<Menu {...props} category={null} />}>
            <MenuFromLink {...props} />
        </Suspense>
    );
}

function MenuFromLink(props: MenuSectionProps) {
    return <Menu {...props} category={useSearchParams().get("category")} />;
}

function Menu({ products, categories, category }: MenuProps) {
    const t = useTranslations("MenuPage");
    const isEnglish = useLocale() === "en";
    const [search, setSearch] = useState("");
    const [lastCategory, setLastCategory] = useState(category);

    // Next.js keeps this page's state, so a link to a category must clear an old search
    if (category !== lastCategory) {
        setLastCategory(category);
        if (category !== null) setSearch("");
    }

    const isFiltering = category !== null || search.trim() !== "";
    const results = filterProducts(products, category, search);

    const activeCategory = categories.find(({ slug }) => slug === category);
    const groups = isFiltering
        ? [
              {
                  title: activeCategory
                      ? (isEnglish && activeCategory.nameEn) || activeCategory.nameAr
                      : t("results"),
                  products: results,
              },
          ]
        : [
              { title: t("featured"), products: products.filter((product) => product.isFeatured) },
              { title: t("rest"), products: products.filter((product) => !product.isFeatured) },
          ];

    // Keeps the category in the link without loading the page again
    function updateLink(slug: string | null) {
        window.history.replaceState(null, "", slug ? `?category=${slug}` : window.location.pathname);
    }

    // Search covers the whole menu, so it and the category never apply together
    function changeSearch(value: string) {
        setSearch(value);
        if (category !== null) updateLink(null);
    }

    function changeCategory(slug: string | null) {
        updateLink(slug);
        setSearch("");
    }

    return (
        <section className="px-4 py-5.5 md:px-7 md:py-8 xl:px-14">
            <ProductFilters
                categories={categories}
                category={category}
                onCategoryChange={changeCategory}
                search={search}
                onSearchChange={changeSearch}
            />

            {/* Tells screen readers how many products are left after each change */}
            <p role="status" className="sr-only">
                {isFiltering && t("count", { count: results.length })}
            </p>

            {results.length === 0 ? (
                <Empty className="mt-5 md:mt-7">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <SearchX aria-hidden="true" />
                        </EmptyMedia>
                        <EmptyTitle className="text-[22px] leading-8">{t("emptyTitle")}</EmptyTitle>
                        <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                        <Button onClick={() => changeCategory(null)}>{t("showAll")}</Button>
                    </EmptyContent>
                </Empty>
            ) : (
                // A real menu can have nothing featured, then that title is left out
                groups.filter((group) => group.products.length > 0).map((group) => (
                    <div key={group.title} className="mt-5 md:mt-7">
                        <h2 className="text-[22px] leading-8 font-bold md:text-[27px] md:leading-9.75">
                            {group.title}
                        </h2>
                        <ul className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4">
                            {group.products.map((product) => (
                                <li key={product.slug}>
                                    <ProductCard product={product} />
                                </li>
                            ))}
                        </ul>
                    </div>
                ))
            )}
        </section>
    );
}
