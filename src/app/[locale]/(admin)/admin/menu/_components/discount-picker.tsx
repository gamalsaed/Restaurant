"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { cn } from "cn";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { useLayoutEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AdminProduct } from "@/shared/_types/admin-products.types";
import type { DataTableFeatures } from "@/shared/_types/data-table.types";
import { DataTable } from "@/shared/components/data-table/data-table";
import { useCategories } from "../../categories/_hooks/use-categories";
import { movePagination } from "../../orders/_utils/orders-table.utils";
import { useProductFormat } from "../_hooks/use-product-format";
import { useProducts } from "../_hooks/use-products";
import { useProductsFilters } from "../_hooks/use-products-filters";
import type { ProductsManagementProps } from "../_types/products.types";
import { getProductsHref, productsUrlParsers } from "../_utils/products.utils";
import { DiscountStatus } from "./discount-fields";
import { DiscountSheet } from "./discount-sheet";
import { ProductsFilters } from "./products-filters";

const column = createColumnHelper<DataTableFeatures, AdminProduct>();

// Names of their own in the link, so the menu's filters stay next to them for the way back
const urlKeys = {
  page: "discountPage",
  type: "discountType",
  categoryId: "discountCategory",
  availability: "discountAvailability",
};

function Name({ product, currency }: { product: AdminProduct; currency: string }) {
  const t = useTranslations("Admin.Products.Badges");
  const name = useProductFormat(currency).getName(product);
  return (
    <span className="flex items-center gap-2 font-bold">
      <span title={name} className="block max-w-60 truncate">
        <bdi>{name}</bdi>
      </span>
      {product.status === "DRAFT" && <Badge variant="neutral">{t("draft")}</Badge>}
    </span>
  );
}

function Category({ product, currency }: { product: AdminProduct; currency: string }) {
  return useProductFormat(currency).getName(product.category);
}

function Price({ product, currency }: { product: AdminProduct; currency: string }) {
  const t = useTranslations("Admin.Products.Discount");
  return useProductFormat(currency).getPrice(product) ?? t("unknownPrice");
}

function Discount({ product }: { product: AdminProduct }) {
  const t = useTranslations("Admin.Products.Discount");
  if (product.discountPercent !== null) return <DiscountStatus product={product} />;
  return <span className="text-muted-foreground">{t(product.kind === "COMBO" ? "comboReason" : "none")}</span>;
}

function OpenButton({ product, currency, onOpen }: {
  product: AdminProduct;
  currency: string;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations("Admin.Products.Discount");
  const { getName } = useProductFormat(currency);
  // Nothing to do with a combo, unless it still has an old discount
  if (product.kind === "COMBO" && product.discountPercent === null) return null;
  const label = product.discountPercent === null ? "add" : "edit";
  return (
    <Button
      type="button"
      variant="outline"
      className="h-9 min-w-0 px-3 text-xs max-md:h-11"
      aria-label={t(`${label}For`, { name: getName(product) })}
      onClick={() => onOpen(product.id)}
    >
      {t(label)}
    </Button>
  );
}

export function DiscountPicker({ userId, currency }: ProductsManagementProps) {
  const t = useTranslations("Admin.Products.Discount");
  const tTable = useTranslations("Admin.Products.Table");
  const { getName } = useProductFormat(currency);
  const [menuUrl] = useQueryStates(productsUrlParsers);
  const { filters, setPage, ...filtersProps } = useProductsFilters(urlKeys);
  const products = useProducts(userId, filters);
  const categories = useCategories(userId);
  const [openedId, setOpenedId] = useState<string>();
  // Next.js keeps this page when the admin leaves, so close it for next time
  useLayoutEffect(() => () => setOpenedId(undefined), []);

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("nameAr", {
          header: t("product"),
          cell: ({ row }) => <Name product={row.original} currency={currency} />,
        }),
        column.accessor("category", {
          header: tTable("category"),
          cell: ({ row }) => <Category product={row.original} currency={currency} />,
        }),
        column.display({
          id: "price",
          header: tTable("price"),
          cell: ({ row }) => <Price product={row.original} currency={currency} />,
        }),
        column.display({ id: "discount", header: t("title"), cell: ({ row }) => <Discount product={row.original} /> }),
        column.display({
          id: "actions",
          header: tTable("actions"),
          cell: ({ row }) => <OpenButton product={row.original} currency={currency} onOpen={setOpenedId} />,
        }),
      ]),
    [t, tTable, currency],
  );

  const pagination = products.data?.pagination;
  const hasOtherPages = !!pagination && pagination.total > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-9 font-bold">{t("pageTitle")}</h1>
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("pageText")}</p>
        </div>
        <Link href={getProductsHref(menuUrl)} className={cn(buttonVariants({ variant: "outline" }))}>
          <ChevronLeft aria-hidden="true" className="ltr:order-first" />
          {t("back")}
        </Link>
      </div>
      <ProductsFilters
        {...filtersProps}
        filters={filters} categories={categories.data?.data} currency={currency} />
      <DataTable
        label={t("pageTitle")}
        data={products.data?.data}
        columns={columns}
        getRowId={(product) => product.id}
        pagination={
          pagination && products.isPlaceholderData
            ? movePagination({ ...pagination, limit: filters.limit }, filters.page)
            : pagination
        }
        onPageChange={setPage}
        isLoading={products.isPending}
        isFetching={products.isFetching && (products.isPlaceholderData || products.isError)}
        isError={products.isError}
        onRetry={products.refetch}
        errorMessage={tTable("error")}
        emptyMessage={tTable(hasOtherPages ? "emptyPage" : filtersProps.hasActiveFilters ? "noMatches" : "noProducts")}
        renderCard={(product) => (
          <div className="flex flex-col gap-2 p-4 text-[0.8125rem]">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 text-base font-bold wrap-anywhere">{getName(product)}</p>
              <OpenButton product={product} currency={currency} onOpen={setOpenedId} />
            </div>
            <p className="text-muted-foreground">
              {getName(product.category)} · <Price product={product} currency={currency} />
            </p>
            <Discount product={product} />
          </div>
        )}
      />
      {openedId && (
        <DiscountSheet
          key={openedId}
          productId={openedId}
          userId={userId}
          currency={currency}
          onClose={() => setOpenedId(undefined)}
        />
      )}
    </div>
  );
}
