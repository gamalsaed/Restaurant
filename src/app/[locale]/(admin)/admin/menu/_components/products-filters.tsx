import { ListFilter, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductsFiltersProps } from "../_types/products.types";

export function ProductsFilters({
  filters,
  searchInput,
  setSearchInput,
  setCategoryId,
  setAvailability,
  hasActiveFilters,
  clearFilters,
  categories = [],
  currency,
}: ProductsFiltersProps) {
  const t = useTranslations("Admin.Products.Filters");
  const { getName } = useProductFormat(currency);
  const id = useId();
  const cardRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const categoryItems = [
    { value: null, label: t("allCategories") },
    ...categories.map((category) => ({
      value: category.id,
      // Products can still be in it, so it stays here
      label: category.isActive ? getName(category) : t("categoryOff", { name: getName(category) }),
    })),
  ];
  const availabilityItems = [
    { value: null, label: t("allAvailability") },
    { value: "available", label: t("available") },
    { value: "unavailable", label: t("unavailable") },
  ] as const;

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-label={t("label")}
      className="relative grid gap-3 rounded-xl border bg-card p-4 outline-none sm:grid-cols-2 xl:grid-cols-3"
    >
      <div className="flex min-w-0 flex-col gap-2 sm:max-xl:col-span-2">
        <Label htmlFor={`${id}-search`}>{t("search")}</Label>
        <InputGroup>
          <InputGroupInput
            ref={searchRef}
            id={`${id}-search`}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={t("searchPlaceholder")}
            dir={searchInput ? "auto" : undefined}
            autoComplete="off"
            enterKeyHint="search"
            className="px-3! text-ellipsis rtl:text-right"
          />
          <InputGroupAddon align="inline-end">
            {searchInput && (
              <InputGroupButton
                size="icon-sm"
                className="min-w-0 text-muted-foreground"
                aria-label={t("clearSearch")}
                onClick={() => {
                  setSearchInput("");
                  searchRef.current?.focus();
                }}
              >
                <X aria-hidden="true" />
              </InputGroupButton>
            )}
            <Search aria-hidden="true" />
          </InputGroupAddon>
        </InputGroup>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={`${id}-category`}>{t("category")}</Label>
        <Select
          items={categoryItems}
          value={filters.categoryId ?? null}
          onValueChange={(category) => setCategoryId(category ?? undefined)}
        >
          <SelectTrigger id={`${id}-category`} icon={<ListFilter />} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {categoryItems.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={`${id}-availability`}>{t("availability")}</Label>
        <Select
          items={availabilityItems}
          value={filters.availability ?? null}
          onValueChange={(availability) => setAvailability(availability ?? undefined)}
        >
          <SelectTrigger id={`${id}-availability`} icon={<ListFilter />} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {availabilityItems.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {/* In the corner above the fields, so nothing moves when it shows up */}
      {(hasActiveFilters || searchInput) && (
        <Button
          variant="link"
          size="xs"
          className="absolute end-3 top-3.5 after:absolute after:-inset-2"
          onClick={() => {
            clearFilters();
            // The button is about to go away, don't lose the keyboard's place
            cardRef.current?.focus();
          }}
        >
          <X aria-hidden="true" />
          {t("clear")}
        </Button>
      )}
    </section>
  );
}
