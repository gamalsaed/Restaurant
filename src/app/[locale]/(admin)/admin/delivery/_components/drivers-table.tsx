import { createColumnHelper } from "@tanstack/react-table";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "cn";
import { useMemo } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { AdminDriverListItem } from "@/features/admin-drivers/_types/admin-drivers.types";
import { getDriverHref } from "@/features/admin-drivers/_utils/drivers-filters.utils";
import { Link } from "@/i18n/navigation";
import type { DataTableFeatures } from "@/shared/_types/data-table.types";
import { DataTable } from "@/shared/components/data-table/data-table";
import { AccountBadge } from "../../customers/_components/account-badge";
import { getDriverCode } from "../../orders/[orderId]/_utils/driver-dialog.utils";
import type { DriversTableProps } from "../_types/drivers.types";
import { AvailabilityBadge } from "./availability-badge";

const column = createColumnHelper<DataTableFeatures, AdminDriverListItem>();

export function DriversTable({ drivers, pagination, filters, ...table }: DriversTableProps) {
  const t = useTranslations("Admin.Drivers.Table");
  const format = useFormatter();

  const columns = useMemo(() => {
    const count = (value: number) => format.number(value, { numberingSystem: "latn" });

    return column.columns([
      column.accessor("number", {
        header: t("number"),
        cell: ({ getValue }) => (
          <span dir="ltr" className="font-bold">
            {getDriverCode(getValue())}
          </span>
        ),
      }),
      column.accessor("name", {
        header: t("name"),
        // Cut when it's too long, the title shows all of it
        cell: ({ getValue }) => (
          <bdi title={getValue()} className="inline-block max-w-40 truncate align-middle">
            {getValue()}
          </bdi>
        ),
      }),
      column.accessor((driver) => driver.username || driver.email, {
        id: "login",
        header: t("login"),
        cell: ({ getValue }) => (
          <span dir="ltr" title={getValue()} className="inline-block max-w-52 truncate align-middle">
            {getValue()}
          </span>
        ),
      }),
      column.accessor("phoneNumber", {
        header: t("phone"),
        cell: ({ getValue }) => <span dir="ltr">{getValue() || "—"}</span>,
      }),
      column.accessor("accountStatus", {
        header: t("account"),
        cell: ({ getValue }) => <AccountBadge status={getValue()} />,
      }),
      column.accessor("availability", {
        header: t("availability"),
        cell: ({ getValue }) => <AvailabilityBadge availability={getValue()} />,
      }),
      column.accessor("activeCount", {
        header: t("active"),
        cell: ({ getValue }) => count(getValue()),
      }),
      column.accessor("deliveredCount", {
        header: t("delivered"),
        cell: ({ getValue }) => count(getValue()),
      }),
      column.accessor("failedCount", {
        header: t("failed"),
        cell: ({ getValue }) => count(getValue()),
      }),
      column.display({
        id: "actions",
        header: t("actions"),
        cell: ({ row: { original: driver } }) => (
          <Link
            href={getDriverHref(driver.id, filters)}
            aria-label={t("viewDriver", { name: driver.name })}
            className={cn(buttonVariants({ variant: "outline" }), "h-9 min-w-0 px-3 text-xs")}
          >
            {t("view")}
          </Link>
        ),
      }),
    ]);
  }, [t, format, filters]);

  function getEmptyMessage() {
    // An old link, or the list got shorter. "Previous" goes to the last page
    if (pagination && pagination.total > 0) return t("emptyPage");
    if (filters.search) return t("noMatches");
    if (filters.status === "ARCHIVED") return t("noArchived");
    return t(filters.status ? "noMatches" : "noDrivers");
  }

  return (
    <DataTable
      {...table}
      label={t("label")}
      data={drivers}
      columns={columns}
      getRowId={(driver) => driver.id}
      pagination={pagination}
      errorMessage={t("error")}
      emptyMessage={getEmptyMessage()}
    />
  );
}
