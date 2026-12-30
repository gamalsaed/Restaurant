"use client";

import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useCategories } from "../../categories/_hooks/use-categories";
import { movePagination } from "../../orders/_utils/orders-table.utils";
import { useProducts } from "../_hooks/use-products";
import { useProductsFilters } from "../_hooks/use-products-filters";
import type { ProductsManagementProps } from "../_types/products.types";
import { getPriceSummary, getProductHref } from "../_utils/products.utils";
import { ProductsFilters } from "./products-filters";
import { ProductsTable } from "./products-table";

export function ProductsManagement({ userId, currency }: ProductsManagementProps) {
  const t = useTranslations("Admin.Products");
  const { url, filters, setPage, ...filtersProps } = useProductsFilters();
  const products = useProducts(userId, filters);
  const categories = useCategories(userId);
  const getHref = useCallback((id: string) => getProductHref(id, url), [url]);

  const rows = products.data?.data;
  const pagination = products.data?.pagination;

  return (
    <div className="flex flex-col gap-4">
      {rows?.some((product) => !getPriceSummary(product).isVerified) && (
        <Alert variant="warning" role="note">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>{t("pendingTitle")}</AlertTitle>
          <AlertDescription>{t("pendingText")}</AlertDescription>
        </Alert>
      )}
      <ProductsFilters
        {...filtersProps}
        filters={filters}
        categories={categories.data?.data}
        currency={currency}
      />
      <ProductsTable
        products={rows}
        pagination={
          pagination && products.isPlaceholderData
            ? movePagination({ ...pagination, limit: filters.limit }, filters.page)
            : pagination
        }
        onPageChange={setPage}
        hasActiveFilters={filtersProps.hasActiveFilters}
        // Not isLoading, that one is false while the computer is offline
        isLoading={products.isPending}
        isFetching={products.isFetching && (products.isPlaceholderData || products.isError)}
        isError={products.isError}
        onRetry={products.refetch}
        getHref={getHref}
        currency={currency}
      />
    </div>
  );
}
