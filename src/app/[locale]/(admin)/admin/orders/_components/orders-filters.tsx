import { useId, useRef } from "react";
import { ListFilter, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { OrderStatus } from "@/generated/prisma/enums";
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
import type { OrdersFiltersProps } from "../_types/orders-filters.types";
import { OrdersDateFilter } from "./orders-date-filter";
import { OrdersDriverFilter } from "./orders-driver-filter";

export function OrdersFilters({
  filters,
  searchInput,
  setSearchInput,
  setStatus,
  setDate,
  setBuyer,
  setDriverId,
  hasActiveFilters,
  clearFilters,
  timeZone,
  drivers,
  isDriversError,
  onDriversRetry,
}: OrdersFiltersProps) {
  const t = useTranslations("Admin.Orders.Filters");
  const tStatus = useTranslations("OrderStatus");
  const id = useId();
  const cardRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const statuses = [
    { value: null, label: t("allStatuses") },
    ...Object.values(OrderStatus).map((status) => ({ value: status, label: tStatus(status) })),
  ];

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-label={t("label")}
      className="relative grid gap-3 rounded-xl border bg-card p-4 outline-none sm:grid-cols-2 xl:grid-cols-4"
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
            // Without it "#1042" shows as "1042#" in Arabic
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
          value={filters.status ?? null}
          onValueChange={(status) => setStatus(status ?? undefined)}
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

      <OrdersDateFilter date={filters.date} endDate={filters.endDate} onChange={setDate} timeZone={timeZone} />

      <Label className="grid gap-2">{t("buyer")}
        <select className="h-10 rounded-md border bg-background px-3" value={filters.buyer ?? ""} onChange={event => setBuyer(event.target.value)}>
          <option value="">{t("allBuyers")}</option>
          <option value="guest">{t("guest")}</option>
          <option value="registered">{t("registered")}</option>
        </select>
      </Label>
      <OrdersDriverFilter
        driverId={filters.driverId}
        onChange={setDriverId}
        drivers={drivers}
        isError={isDriversError}
        onRetry={onDriversRetry}
      />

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
