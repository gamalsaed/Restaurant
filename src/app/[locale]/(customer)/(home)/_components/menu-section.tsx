"use client";

import { SearchX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@/components/ui/empty";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";
import type { MenuSectionProps } from "../_types/home.types";
import { ProductCard } from "./product-card";
import { ProductFilters } from "./product-filters";

// People type "كبده" for "كبدة" and "الحواوشى" for "حواوشي", so treat them as the same
function normalize(text: string) {
    return text
        .toLowerCase()
        .replace(/[\u064B-\u0652\u0640]/g, "") // tashkeel and tatweel
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي");
}

function matchesSearch(product: Product, search: string) {
    const text = normalize(
        [product.nameAr, product.nameEn, product.descriptionAr, product.descriptionEn].join(" "),
    );
    const words = normalize(search).split(/\s+/).filter(Boolean);

    return words.every((word) => text.includes(word.replace(/^ال(?=..)/, "")));
}

export function MenuSection({ products, categories }: MenuSectionProps) {
    const t = useTranslations("HomePage.menu");
    const isEnglish = useLocale() === "en";
    const [category, setCategory] = useState<string | null>(null);
    const [search, setSearch] = useState("");

    const isFiltering = category !== null || search.trim() !== "";
    const results = products.filter(
        (product) =>
            (category === null || product.category.slug === category) &&
            matchesSearch(product, search),
    );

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

    // Search covers the whole menu, so it and the category never apply together
    function changeSearch(value: string) {
        setSearch(value);
        setCategory(null);
    }

    function changeCategory(slug: string | null) {
        setCategory(slug);
        setSearch("");
    }

    return (
        <section id="menu" className="px-4 py-5.5 md:px-7 md:py-8 xl:px-14">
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
                groups.map((group) => (
                    <div key={group.title} className="mt-5 md:mt-7">
                        <h3 className="text-[22px] leading-8 font-bold md:text-[27px] md:leading-9.75">
                            {group.title}
                        </h3>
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
