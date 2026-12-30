import type { RowData, rowSortingFeature, TableOptions } from "@tanstack/react-table";
import type { ReactNode } from "react";

export type DataTableColumnMeta = {
  // For the header and every cell of the column, e.g. "w-40 text-end"
  className?: string;
};

// Columns are created with createColumnHelper<DataTableFeatures, Row>()
export type DataTableFeatures = {
  rowSortingFeature: typeof rowSortingFeature;
  columnMeta: DataTableColumnMeta;
};

export type DataTableColumns<TData extends RowData> = TableOptions<DataTableFeatures, TData>["columns"];

// The id is the column's id
export type DataTableSorting = {
  id: string;
  desc: boolean;
};

// The same shape our list APIs return. Pages start at 1
export type DataTablePageInfo = {
  page: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type DataTablePaginationProps = {
  pagination: DataTablePageInfo;
  onPageChange: (page: number) => void;
};

export type DataTableProps<TData extends RowData> = {
  // One page, already filtered and sorted by the server. Undefined until it loads.
  // Keep data and columns the same reference between renders
  data: TData[] | undefined;
  columns: DataTableColumns<TData>;
  getRowId: (row: TData) => string;
  // Phones show this instead of the columns
  renderCard?: (row: TData) => ReactNode;
  // For a row that has to look different
  getRowClassName?: (row: TData) => string | undefined;
  // Read by screen readers
  label?: string;

  pagination?: DataTablePageInfo;
  onPageChange?: (page: number) => void;

  sorting?: DataTableSorting;
  // Without it no header can be clicked
  onSortingChange?: (sorting: DataTableSorting) => void;

  // The first load, there is nothing to show yet
  isLoading?: boolean;
  // Loading again, the current rows stay
  isFetching?: boolean;
  skeletonRows?: number;

  // Only a flag, so a raw server error can't end up on the page
  isError?: boolean;
  errorMessage?: ReactNode;
  onRetry?: () => void;

  emptyMessage?: ReactNode;
};

export type DataTableMessageProps = {
  colSpan: number;
  children: ReactNode;
  className?: string;
};
