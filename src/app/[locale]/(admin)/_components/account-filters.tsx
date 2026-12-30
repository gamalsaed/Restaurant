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
import { accountStatuses } from "@/features/admin-customers/_schemas/admin-customers.schema";
import type { AccountFiltersProps } from "../_types/account-filters.types";

// The search box and account status of the customers and drivers lists
export function AccountFilters({
  namespace,
  searchInput,
  setSearchInput,
  status,
  setStatus,
  hasActiveFilters,
  clearFilters,
}: AccountFiltersProps) {
  const t = useTranslations(namespace);
  // Drivers and customers have the same account statuses
  const tStatus = useTranslations("Admin.Customers.Status");
  const id = useId();
  const cardRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const statuses = [
    { value: null, label: t("allStatuses") },
    ...accountStatuses.map((value) => ({ value, label: tStatus(value) })),
  ];

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-label={t("label")}
      className="relative grid gap-3 rounded-xl border bg-card p-4 outline-none sm:grid-cols-2"
    >
      <div className="flex min-w-0 flex-col gap-2">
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
        <Label htmlFor={`${id}-status`}>{t("status")}</Label>
        <Select
          items={statuses}
          value={status ?? null}
          onValueChange={(value) => setStatus(value ?? undefined)}
        >
          <SelectTrigger id={`${id}-status`} icon={<ListFilter />} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {statuses.map(({ value, label }) => (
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
