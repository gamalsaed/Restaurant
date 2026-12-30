"use client";

import {
  metaHelper,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type RowData,
} from "@tanstack/react-table";
import { cn } from "cn";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DataTableColumnMeta, DataTableFeatures, DataTableProps } from "../../_types/data-table.types";
import { DataTableMessage } from "./data-table-message";
import { DataTablePagination } from "./data-table-pagination";

// The server filters, sorts and pages, so there are no row models here.
// Sorting is only registered to know which header is active and what a click means
const features: DataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnMeta: metaHelper<DataTableColumnMeta>(),
});

const defaultColumn = { enableSorting: false };
const noRows: never[] = [];

const sortIcons = { asc: ArrowUp, desc: ArrowDown, none: ChevronsUpDown };
const ariaSort = { asc: "ascending", desc: "descending" } as const;

export function DataTable<TData extends RowData>({
  data = noRows,
  columns,
  getRowId,
  renderCard,
  getRowClassName,
  label,
  pagination,
  onPageChange,
  sorting,
  onSortingChange,
  isLoading = false,
  isFetching = false,
  skeletonRows = 10,
  isError = false,
  errorMessage,
  onRetry,
  emptyMessage,
}: DataTableProps<TData>) {
  const t = useTranslations("DataTable");
  const sortingState = useMemo(() => (sorting ? [sorting] : []), [sorting]);

  const table = useTable({
    features,
    columns,
    data,
    getRowId,
    defaultColumn,
    state: { sorting: sortingState },
    manualSorting: true,
    enableSorting: Boolean(onSortingChange),
    enableMultiSort: false,
    // The list always has an order, so a click only switches between the two
    enableSortingRemoval: false,
    sortDescFirst: false,
    onSortingChange: (updater) => {
      const [next] = typeof updater === "function" ? updater(sortingState) : updater;
      if (next) onSortingChange?.(next);
    },
  });

  const leafColumns = table.getAllLeafColumns();
  const { rows } = table.getRowModel();
  const columnsClassName = renderCard && "max-md:hidden";

  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <p role="status" className="sr-only">
        {isLoading && t("loading")}
      </p>

      <Table aria-label={label} aria-busy={isLoading || isFetching}>
        <TableHeader className={cn("bg-background", columnsClassName)}>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => {
                const { column } = header;
                const direction = column.getIsSorted();
                const SortIcon = sortIcons[direction || "none"];
                const content = header.isPlaceholder ? null : <table.FlexRender header={header} />;

                return (
                  <TableHead
                    key={header.id}
                    scope="col"
                    colSpan={header.colSpan}
                    aria-sort={direction ? ariaSort[direction] : undefined}
                    className={column.columnDef.meta?.className}
                  >
                    {column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={column.getToggleSortingHandler()}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {content}
                        <SortIcon aria-hidden="true" className="size-3.5 shrink-0" />
                      </button>
                    ) : (
                      content
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>

        {/* The delay hides the fade when a refresh is quick */}
        <TableBody className={cn("transition-opacity", isFetching && !isLoading && "opacity-60 delay-300")}>
          {isLoading &&
            Array.from({ length: skeletonRows }, (_, index) => (
              <TableRow key={index} className="hover:bg-transparent">
                {leafColumns.map((column, index) => (
                  <TableCell
                    key={column.id}
                    // Two are enough to look like a card on a phone
                    className={cn(column.columnDef.meta?.className, index > 1 && columnsClassName)}
                  >
                    <Skeleton className="inline-block h-4 w-full max-w-24 min-w-10 align-middle" />
                  </TableCell>
                ))}
              </TableRow>
            ))}

          {/* A failed refresh keeps the old rows under the message */}
          {!isLoading && isError && (
            <DataTableMessage colSpan={leafColumns.length} className={cn(rows.length > 0 && "py-3")}>
              <div role="alert" className="text-destructive">
                {errorMessage ?? t("error")}
              </div>
              {onRetry && (
                <Button type="button" variant="outline" loading={isFetching} onClick={onRetry}>
                  {t("retry")}
                </Button>
              )}
            </DataTableMessage>
          )}

          {!isLoading && !isError && rows.length === 0 && (
            <DataTableMessage colSpan={leafColumns.length}>{emptyMessage ?? t("empty")}</DataTableMessage>
          )}

          {!isLoading &&
            rows.map((row) => (
              <Fragment key={row.id}>
                <TableRow className={cn(getRowClassName?.(row.original), columnsClassName)}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id} className={cell.column.columnDef.meta?.className}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
                {renderCard && (
                  <TableRow className="hover:bg-transparent md:hidden">
                    <TableCell colSpan={leafColumns.length} className="p-0 whitespace-normal first:ps-0 last:pe-0">
                      {renderCard(row.original)}
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
        </TableBody>
      </Table>

      {pagination && onPageChange && (
        <DataTablePagination pagination={pagination} onPageChange={onPageChange} />
      )}
    </div>
  );
}
