import { ListFilter } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { OrdersToolbarProps } from "../_types/orders-toolbar.types";
import { dateSortings, getDateSorting } from "../_utils/orders-toolbar.utils";

export function OrdersToolbar({ total, isLoading, sorting, onSortingChange }: OrdersToolbarProps) {
  const t = useTranslations("Admin.Orders.Toolbar");

  const options = [
    { value: "newest", label: t("newest") },
    { value: "oldest", label: t("oldest") },
  ] as const;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex flex-wrap items-center gap-x-1.5 font-bold">
        <h2>{t("title")}</h2>
        {/* Always here, so screen readers hear the new count after a filter */}
        <div aria-live="polite">
          {isLoading && <Skeleton className="h-4 w-20" />}
          {total !== undefined && (
            <>
              <span aria-hidden="true">· </span>
              {t("count", { total })}
            </>
          )}
        </div>
      </div>

      <Select
        items={options}
        value={getDateSorting(sorting)}
        onValueChange={(value) => value && onSortingChange(dateSortings[value])}
      >
        <SelectTrigger
          aria-label={t("sort")}
          icon={<ListFilter className="text-foreground" />}
          className="flex-row-reverse gap-2 px-4 font-bold data-placeholder:text-foreground"
        >
          {/* The placeholder shows when a table header sorts by something else */}
          <SelectValue
            placeholder={t("otherSorting", {
              sorting: `${sorting.id}_${sorting.desc ? "desc" : "asc"}`,
            })}
          />
        </SelectTrigger>
        <SelectContent align="end" alignItemWithTrigger={false}>
          <SelectGroup>
            {options.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
