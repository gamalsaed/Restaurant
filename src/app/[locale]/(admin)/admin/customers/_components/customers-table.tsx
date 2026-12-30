import { createColumnHelper } from "@tanstack/react-table";
import { cn } from "cn";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { AdminCustomerListItem } from "@/features/admin-customers/_types/admin-customers.types";
import { getCustomerCode } from "@/features/admin-customers/_utils/customer.utils";
import { getCustomerHref } from "@/features/admin-customers/_utils/customers-filters.utils";
import { Link } from "@/i18n/navigation";
import type { DataTableFeatures } from "@/shared/_types/data-table.types";
import { DataTable } from "@/shared/components/data-table/data-table";
import type { CustomersTableProps } from "../_types/customers.types";
import { AccountBadge } from "./account-badge";

const column = createColumnHelper<DataTableFeatures, AdminCustomerListItem>();

function CustomerDate({ value, timeZone }: { value: string; timeZone: string }) {
  const format = useFormatter();
  const base = { timeZone, numberingSystem: "latn" } as const;
  const date = new Date(value);
  // The year only matters for an older date
  const year = { ...base, year: "numeric" } as const;
  const isThisYear = format.dateTime(date, year) === format.dateTime(new Date(), year);
  const fullDate = format.dateTime(date, { ...base, dateStyle: "full", timeStyle: "short" });

  return (
    <time dateTime={value} title={fullDate}>
      <span aria-hidden="true">
        {format.dateTime(date, {
          ...base,
          day: "numeric",
          month: "long",
          year: isThisYear ? undefined : "numeric",
        })}
      </span>
      <span className="sr-only">{fullDate}</span>
    </time>
  );
}

export function CustomersTable({
  customers,
  pagination,
  hasActiveFilters,
  filters,
  timeZone,
  ...table
}: CustomersTableProps) {
  const t = useTranslations("Admin.Customers.Table");
  const format = useFormatter();

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("number", {
          header: t("number"),
          cell: ({ getValue }) => (
            <span dir="ltr" className="font-bold">
              {getCustomerCode(getValue())}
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
        column.accessor("email", {
          header: t("email"),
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
        column.accessor("ordersCount", {
          header: t("ordersCount"),
          cell: ({ getValue }) => format.number(getValue(), { numberingSystem: "latn" }),
        }),
        column.accessor("lastOrderAt", {
          header: t("lastOrder"),
          cell: ({ getValue }) => {
            const date = getValue();
            return date ? <CustomerDate value={date} timeZone={timeZone} /> : "—";
          },
        }),
        column.accessor("createdAt", {
          header: t("createdAt"),
          cell: ({ getValue }) => <CustomerDate value={getValue()} timeZone={timeZone} />,
        }),
        column.display({
          id: "actions",
          header: t("actions"),
          cell: ({ row: { original: customer } }) => (
            <Link
              href={getCustomerHref(customer.id, filters)}
              aria-label={t("viewCustomer", { name: customer.name })}
              className={cn(buttonVariants({ variant: "outline" }), "h-9 min-w-0 px-3 text-xs")}
            >
              {t("view")}
            </Link>
          ),
        }),
      ]),
    [t, format, timeZone, filters],
  );

  function getEmptyMessage() {
    // An old link, or the list got shorter. "Previous" goes to the last page
    if (pagination && pagination.total > 0) return t("emptyPage");
    return t(hasActiveFilters ? "noMatches" : "noCustomers");
  }

  return (
    <DataTable
      {...table}
      label={t("label")}
      data={customers}
      columns={columns}
      getRowId={(customer) => customer.id}
      pagination={pagination}
      errorMessage={t("error")}
      emptyMessage={getEmptyMessage()}
    />
  );
}
