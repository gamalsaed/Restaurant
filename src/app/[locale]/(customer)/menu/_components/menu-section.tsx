"use client";

import { SearchX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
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
    const topRef = useRef<HTMLDivElement>(null);

    // Next.js keeps this page's state, so a link to a category must clear an old search
    if (category !== lastCategory) {
        setLastCategory(category);
        if (category !== null) setSearch("");
    }

    const isFiltering = category !== null || search.trim() !== "";
    const results = filterProducts(products, category, search);

    const byCategory = categories.map(({ slug, nameAr, nameEn }) => ({
        key: slug,
        title: (isEnglish && nameEn) || nameAr,
        products: results.filter((product) => product.category.slug === slug),
    }));
    // The featured dishes come first, and stay in their own category too.
    // Keys start with a character no slug has, so they can't clash with a category
    const groups =
        search.trim() !== ""
            ? [{ key: ":results", title: t("results"), products: results }]
            : category === null
              ? [
                    { key: ":featured", title: t("featured"), products: results.filter(({ isFeatured }) => isFeatured) },
                    ...byCategory,
                ]
              : byCategory;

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
        // The buttons stay on screen while scrolling, and a new list has to start from its top
        const top = topRef.current;
        if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView();
    }

    return (
        <section className="px-4 pt-6 pb-9 md:px-7 md:pt-10 md:pb-14 xl:px-14">
            <ProductFilters
                categories={categories}
                category={category}
                onCategoryChange={changeCategory}
                search={search}
                onSearchChange={changeSearch}
                topRef={topRef}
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
                    <div key={group.key} className="mt-6 md:mt-9">
                        <h2 className="text-2xl leading-9 font-black md:text-[32px] md:leading-11.5">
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
