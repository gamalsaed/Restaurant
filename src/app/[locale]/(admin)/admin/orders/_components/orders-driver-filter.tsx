import { useId, useRef } from "react";
import { Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import type { DriverFilterProps } from "../_types/orders-filters.types";
import { hasSameName } from "../_utils/orders-filters.utils";

export function OrdersDriverFilter({
  driverId,
  onChange,
  drivers,
  isError,
  onRetry,
}: DriverFilterProps) {
  const t = useTranslations("Admin.Orders.Filters");
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isLoading = !drivers && !isError;
  // After a failed refresh the old list still works
  const isFailed = !drivers && isError;

  const options: { value: string | null; label: string }[] = [
    { value: null, label: t("allDrivers") },
    { value: "unassigned", label: t("unassigned") },
    ...(drivers ?? []).map((driver) => ({
      value: driver.id,
      label: hasSameName(drivers ?? [], driver)
        ? t("driverWithNumber", { name: driver.name, number: String(driver.number) })
        : driver.name,
    })),
  ];
  // A shared link can name a driver who isn't loaded yet or isn't in the list anymore.
  // The filter still works, so show it instead of an empty field
  if (driverId && !options.some(({ value }) => value === driverId)) {
    options.push({ value: driverId, label: t(isLoading ? "loadingDrivers" : "unknownDriver") });
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>{t("driver")}</Label>
      <Select
        items={options}
        value={driverId ?? null}
        onValueChange={(value) => onChange(value ?? undefined)}
      >
        <SelectTrigger
          ref={triggerRef}
          id={id}
          icon={isLoading ? <Spinner aria-hidden="true" /> : <Truck />}
          aria-busy={isLoading}
          aria-describedby={isFailed ? `${id}-error` : undefined}
          className="w-full"
        >
          {/* Long names are cut at their end, also an Arabic name on the English page */}
          <SelectValue dir="auto" className="block! flex-initial truncate" />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {options.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectGroup>
          {(isLoading || drivers?.length === 0) && (
            <SelectGroup>
              <SelectLabel>{t(isLoading ? "loadingDrivers" : "noDrivers")}</SelectLabel>
            </SelectGroup>
          )}
        </SelectContent>
      </Select>
      {isFailed && (
        <p role="alert" id={`${id}-error`} className="text-xs text-destructive">
          {t("driversError")}{" "}
          <Button
            variant="link"
            size="xs"
            className="px-1 underline"
            onClick={() => {
              // This button goes away while it loads
              triggerRef.current?.focus();
              onRetry();
            }}
          >
            {t("retry")}
          </Button>
        </p>
      )}
    </div>
  );
}
