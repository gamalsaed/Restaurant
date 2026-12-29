import { cn } from "cn";
import { TableCell, TableRow } from "@/components/ui/table";
import type { DataTableMessageProps } from "../../_types/data-table.types";

export function DataTableMessage({ colSpan, children, className }: DataTableMessageProps) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="p-0 whitespace-normal first:ps-0 last:pe-0">
        {/* As wide as the visible part, so it stays centered when the table scrolls sideways */}
        <div
          className={cn(
            "sticky start-0 flex w-[calc(100cqw-2px)] flex-wrap items-center justify-center gap-x-4 gap-y-3 px-5 py-14 text-center text-sm text-muted-foreground",
            className,
          )}
        >
          {children}
        </div>
      </TableCell>
    </TableRow>
  );
}
