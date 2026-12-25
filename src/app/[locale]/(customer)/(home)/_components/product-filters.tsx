import { Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupInput,
} from "@/components/ui/input-group";
import type { ProductFiltersProps } from "../../_types/product.types";

export function ProductFilters({
    categories,
    category,
    onCategoryChange,
    search,
    onSearchChange,
}: ProductFiltersProps) {
    const t = useTranslations("HomePage.menu");
    const isEnglish = useLocale() === "en";

    const options = [
        { slug: null, name: t("all") },
        ...categories.map(({ slug, nameAr, nameEn }) => ({
            slug,
            name: (isEnglish && nameEn) || nameAr,
        })),
    ];

    return (
        <>
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-6">
                <div>
                    <p className="text-xs leading-4.25 font-bold text-primary">{t("eyebrow")}</p>
                    <h2 className="mt-1 text-[28px] leading-10.25 font-bold md:text-[40px] md:leading-14.5">
                        {t("title")}
                    </h2>
                    <p className="mt-1 text-[15px] leading-5.5 text-muted-foreground">
                        {t("description")}
                    </p>
                </div>

                <InputGroup className="md:w-58 xl:w-80">
                    <InputGroupAddon>
                        <Search aria-hidden="true" className="size-5" />
                    </InputGroupAddon>
                    <InputGroupInput
                        value={search}
                        onChange={(event) => onSearchChange(event.target.value)}
                        placeholder={t("searchPlaceholder")}
                        aria-label={t("searchLabel")}
                        enterKeyHint="search"
                    />
                    {search && (
                        <InputGroupAddon align="inline-end">
                            <InputGroupButton
                                size="icon-sm"
                                className="min-w-0"
                                aria-label={t("clearSearch")}
                                onClick={() => onSearchChange("")}
                            >
                                <X aria-hidden="true" />
                            </InputGroupButton>
                        </InputGroupAddon>
                    )}
                </InputGroup>
            </div>

            {/* On mobile the row scrolls sideways up to the screen edges */}
            <div
                role="group"
                aria-label={t("categories")}
                className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:mt-7 md:flex-wrap md:gap-2.5 md:overflow-visible md:px-0"
            >
                {options.map((option) => {
                    const isActive = option.slug === category;

                    return (
                        <Button
                            key={option.slug ?? "all"}
                            variant={isActive ? "default" : "outline"}
                            aria-pressed={isActive}
                            className="min-w-0"
                            onClick={() => onCategoryChange(option.slug)}
                        >
                            {option.name}
                        </Button>
                    );
                })}
            </div>
        </>
    );
}
