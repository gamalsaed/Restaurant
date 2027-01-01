import { useRef } from "react";
import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { DataTablePagination } from "@/shared/components/data-table/data-table-pagination";
import { ErrorBox } from "@/shared/components/error-box";
import type { DriverListProps } from "../_types/driver-dialog.types";
import { DriverRow } from "./driver-row";

export function DriverList({ picker, labelId, currentDriverId, onGo }: DriverListProps) {
  const t = useTranslations("Admin.Orders.Details.Actions.drivers");
  const { drivers, pagination, isWaiting } = picker;
  const listRef = useRef<HTMLDivElement>(null);

  if (picker.isLoading) {
    return (
      <div aria-hidden="true" className="grid gap-4">
        {[1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-17 rounded-lg" />
        ))}
      </div>
    );
  }

  // An old list could show a busy driver as free, so it isn't shown after a failed refresh
  if (picker.isError || !pagination) {
    return (
      <div className="flex flex-col items-start gap-3">
        <ErrorBox error={t("loadError")} />
        <Button
          variant="outline"
          loading={picker.isFetching}
          focusableWhenDisabled
          onClick={() => picker.refetch()}
        >
          {t("retry")}
        </Button>
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      tabIndex={-1}
      className={cn(
        "flex flex-col gap-4 rounded-lg outline-none transition-opacity",
        // The delay hides the fade when the answer is quick
        isWaiting && "opacity-60 delay-300",
      )}
    >
      {drivers.length > 0 ? (
        <RadioGroup
          aria-labelledby={labelId}
          value={picker.selectedId}
          onValueChange={(driverId) => driverId && picker.select(driverId)}
          disabled={isWaiting}
          className="gap-4"
        >
          {drivers.map((driver) => (
            <DriverRow
              key={driver.id}
              driver={driver}
              isSelected={driver.id === picker.selectedId}
              isCurrent={driver.id === currentDriverId}
              onGo={onGo}
              // Not from a list that is being asked again
              isGoDisabled={isWaiting || picker.isFetching}
            />
          ))}
        </RadioGroup>
      ) : (
        <p className="rounded-lg bg-background px-4 py-10 text-center text-sm text-muted-foreground">
          {t(picker.search ? "noMatches" : "noDrivers")}
        </p>
      )}
      {drivers.length > 0 && !drivers.some(({ canAssign }) => canAssign) && (
        <p className="text-[13px] text-muted-foreground">{t("noneAvailable")}</p>
      )}
      {pagination.totalPages > 1 && (
        <DataTablePagination
          pagination={pagination}
          onPageChange={(page) => {
            picker.setPage(page);
            // The button that was used can be off on the new page, don't lose the keyboard's place
            listRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
