import type { DataTableSorting } from "@/shared/_types/data-table.types";

export const dateSortings = {
  newest: { id: "createdAt", desc: true },
  oldest: { id: "createdAt", desc: false },
} satisfies Record<string, DataTableSorting>;

// null when a table header sorts by something else
export function getDateSorting({ id, desc }: DataTableSorting): keyof typeof dateSortings | null {
  if (id !== "createdAt") return null;
  return desc ? "newest" : "oldest";
}
