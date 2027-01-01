import { Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupInput,
} from "@/components/ui/input-group";
import type { ProductFiltersProps } from "../_types/menu.types";

export function ProductFilters({
    categories,
    category,
    onCategoryChange,
    search,
    onSearchChange,
    topRef,
}: ProductFiltersProps) {
    const t = useTranslations("MenuPage");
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
                    <h1 className="mt-1 text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
                        {t("title")}
                    </h1>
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

            {/* The buttons move with the screen, this stays in its place. Scrolling to it shows the buttons with
                the list right under them, however many rows they take */}
            <div ref={topRef} className="mt-3 md:mt-5" />

            {/* Stays on top while scrolling. On mobile the row scrolls sideways up to the screen edges */}
            <div
                role="group"
                aria-label={t("categories")}
                className="sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-background px-4 py-2.5 [scrollbar-width:none] md:-mx-7 md:flex-wrap md:gap-2.5 md:overflow-visible md:px-7 xl:-mx-14 xl:px-14"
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
