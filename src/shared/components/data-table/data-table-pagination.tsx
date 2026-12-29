import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";
import type { DataTablePaginationProps } from "../../_types/data-table.types";

export function DataTablePagination({ pagination, onPageChange }: DataTablePaginationProps) {
  const t = useTranslations("DataTable");
  const { page, total, totalPages, hasNextPage, hasPreviousPage } = pagination;

  if (total === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {t("pageInfo", { page, totalPages, total })}
      </p>

      <Pagination aria-label={t("pagination")} className="mx-0 w-auto">
        <PaginationContent className="gap-1.5">
          <PaginationItem>
            <Button
              type="button"
              variant="outline"
              className="min-w-20"
              disabled={!hasPreviousPage}
              // The list may have become shorter than the page we are on
              onClick={() => onPageChange(Math.min(page - 1, totalPages))}
            >
              {t("previous")}
            </Button>
          </PaginationItem>
          <PaginationItem>
            <span
              aria-current="page"
              className="flex h-11 min-w-9 items-center justify-center rounded-lg bg-cream px-2 text-sm font-bold"
            >
              <span className="sr-only">{t("page")} </span>
              {t("pageNumber", { page })}
            </span>
          </PaginationItem>
          <PaginationItem>
            <Button
              type="button"
              variant="outline"
              className="min-w-20"
              disabled={!hasNextPage}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRight aria-hidden="true" className="rtl:rotate-180" />
              {t("next")}
            </Button>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
