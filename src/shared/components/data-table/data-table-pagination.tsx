import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination";
import type { DataTablePaginationProps } from "../../_types/data-table.types";

// The current page with its neighbours, then the first and last page
function getPages(page: number, totalPages: number) {
  const start = Math.max(1, Math.min(page - 1, totalPages - 2));
  const isNear = (number: number) => number >= start && number < start + 3;
  return Array.from({ length: totalPages }, (_, index) => index + 1)
    .filter((number) => number === 1 || number === totalPages || isNear(number))
    .map((number, index, shown) => ({
      number,
      isNear: isNear(number),
      hasGap: index > 0 && number - shown[index - 1] > 1,
    }));
}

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
        <PaginationContent className="flex-wrap gap-1.5">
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
          {getPages(page, totalPages).map(({ number, isNear, hasGap }) => (
            <Fragment key={number}>
              {hasGap && (
                <PaginationItem className="max-sm:hidden">
                  <PaginationEllipsis className="w-5" />
                </PaginationItem>
              )}
              {/* A phone has room for three numbers only */}
              <PaginationItem className={isNear ? undefined : "max-sm:hidden"}>
                <Button
                  type="button"
                  variant={number === page ? "secondary" : "ghost"}
                  aria-current={number === page ? "page" : undefined}
                  className="min-w-9 px-2"
                  onClick={() => number !== page && onPageChange(number)}
                >
                  <span className="sr-only">{t("page")} </span>
                  {t("pageNumber", { page: number })}
                </Button>
              </PaginationItem>
            </Fragment>
          ))}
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
