import { cn } from "cn";
import { createColumnHelper } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AdminProduct } from "@/shared/_types/admin-products.types";
import type { DataTableFeatures } from "@/shared/_types/data-table.types";
import { DataTable } from "@/shared/components/data-table/data-table";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductsTableProps } from "../_types/products.types";
import { getPriceSummary } from "../_utils/products.utils";
import { DiscountStatus } from "./discount-fields";
import { ProductPriceBadge } from "./product-badges";

const column = createColumnHelper<DataTableFeatures, AdminProduct>();

const draftClassName = "bg-muted/60 text-muted-foreground";

// Published, but customers don't see it. A draft is faded already
const isHidden = ({ status, isAvailable }: AdminProduct) => status === "PUBLISHED" && !isAvailable;

const isStopped = ({ status, comboStop }: AdminProduct) => status === "PUBLISHED" && comboStop !== null;

function LongText({ children }: { children: string }) {
  return (
    // The box follows the page, so an English name starts under its Arabic header too
    <span title={children} className="block max-w-44 truncate">
      <bdi>{children}</bdi>
    </span>
  );
}

function Category({ category, currency }: { category: AdminProduct["category"]; currency: string }) {
  const t = useTranslations("Admin.Products.Badges");
  const { getName } = useProductFormat(currency);
  return (
    <span className="flex items-center gap-1.5">
      <LongText>{getName(category)}</LongText>
      {!category.isActive && <Badge variant="neutral">{t("categoryOff")}</Badge>}
    </span>
  );
}

function Price({ product, currency }: { product: AdminProduct; currency: string }) {
  const price = useProductFormat(currency).getPrice(product);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {price && <span>{price}</span>}
      {/* A confirmed price needs no badge here */}
      {!getPriceSummary(product).isVerified && <ProductPriceBadge product={product} />}
    </span>
  );
}

// The dates are too long for a column, the product's page has them
function Discount({ product }: { product: AdminProduct }) {
  return product.discountPercent === null ? "—" : <DiscountStatus product={product} showDates={false} />;
}

function Options({ product, currency }: { product: AdminProduct; currency: string }) {
  const t = useTranslations("Admin.Products");
  const { getName } = useProductFormat(currency);
  if (product.pricingType !== "VARIANT") return t(`kinds.${product.kind}`);
  if (product.variants.length === 0) {
    return <span className="text-muted-foreground">{t("Table.noOptions")}</span>;
  }
  return <LongText>{product.variants.map(getName).join(" · ")}</LongText>;
}

function ViewLink({ product, href }: { product: AdminProduct; href: string }) {
  const t = useTranslations("Admin.Products.Table");
  return (
    <Link
      href={href}
      aria-label={t("viewProduct", { name: product.nameAr })}
      className={cn(buttonVariants({ variant: "outline" }), "h-9 min-w-0 px-3 text-xs max-md:h-11")}
    >
      {t("view")}
    </Link>
  );
}

export function ProductsTable({
  products,
  pagination,
  hasActiveFilters,
  getHref,
  currency,
  ...table
}: ProductsTableProps) {
  const t = useTranslations("Admin.Products.Table");
  const tBadges = useTranslations("Admin.Products.Badges");
  const tDiscount = useTranslations("Admin.Products.Discount");

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("sku", {
          header: t("sku"),
          cell: ({ getValue }) => <span dir="ltr">{getValue()}</span>,
        }),
        column.accessor("nameAr", {
          header: t("nameAr"),
          cell: ({ getValue, row: { original: product } }) => (
            <div className="flex items-center gap-2 font-bold">
              <LongText>{getValue()}</LongText>
              {/* The faded row says it already, the word shows with the mouse, the keyboard, or always on a touch screen */}
              {product.status === "DRAFT" && (
                <Badge
                  variant="neutral"
                  className="opacity-0 transition-opacity group-focus-within/draft:opacity-100 group-hover/draft:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100"
                >
                  {tBadges("draft")}
                </Badge>
              )}
              {isHidden(product) && <Badge variant="outline">{tBadges("unavailable")}</Badge>}
              {isStopped(product) && <Badge variant="warning">{tBadges("comboStopped")}</Badge>}
            </div>
          ),
        }),
        column.accessor("nameEn", {
          header: t("nameEn"),
          cell: ({ getValue }) => <LongText>{getValue() ?? "—"}</LongText>,
        }),
        column.accessor("category", {
          header: t("category"),
          cell: ({ getValue }) => <Category category={getValue()} currency={currency} />,
        }),
        column.display({
          id: "options",
          header: t("options"),
          cell: ({ row: { original: product } }) => <Options product={product} currency={currency} />,
        }),
        column.display({
          id: "price",
          header: t("price"),
          cell: ({ row: { original: product } }) => <Price product={product} currency={currency} />,
        }),
        column.accessor("discountPercent", {
          header: tDiscount("title"),
          cell: ({ row: { original: product } }) => <Discount product={product} />,
        }),
        column.accessor("isFeatured", {
          header: t("featured"),
          cell: ({ getValue }) => t(getValue() ? "yes" : "no"),
        }),
        column.accessor("displayOrder", { header: t("order") }),
        column.display({
          id: "actions",
          header: t("actions"),
          cell: ({ row: { original: product } }) => <ViewLink product={product} href={getHref(product.id)} />,
        }),
      ]),
    [t, tBadges, tDiscount, currency, getHref],
  );

  function getEmptyMessage() {
    // An old link, or the list got shorter. "Previous" goes to the last page
    if (pagination && pagination.total > 0) return t("emptyPage");
    return t(hasActiveFilters ? "noMatches" : "noProducts");
  }

  return (
    <DataTable
      {...table}
      label={t("label")}
      data={products}
      columns={columns}
      getRowId={(product) => product.id}
      getRowClassName={(product) => (product.status === "DRAFT" ? `group/draft ${draftClassName} hover:bg-muted` : undefined)}
      pagination={pagination}
      errorMessage={t("error")}
      emptyMessage={getEmptyMessage()}
      renderCard={(product) => (
        <div
          className={cn(
            "flex flex-col gap-3 p-4 text-[0.8125rem]",
            product.status === "DRAFT" && draftClassName,
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 wrap-anywhere">
              <p className="text-base font-bold">{product.nameAr}</p>
              {product.nameEn && (
                <p dir="auto" className="text-muted-foreground">
                  {product.nameEn}
                </p>
              )}
            </div>
            <ViewLink product={product} href={getHref(product.id)} />
          </div>
          {product.status === "DRAFT" && (
            <Badge variant="neutral" className="self-start">
              {tBadges("draft")}
            </Badge>
          )}
          {isHidden(product) && (
            <Badge variant="outline" className="self-start">
              {tBadges("unavailable")}
            </Badge>
          )}
          {isStopped(product) && (
            <Badge variant="warning" className="self-start">
              {tBadges("comboStopped")}
            </Badge>
          )}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 *:[dt]:text-muted-foreground">
            <dt>{t("sku")}</dt>
            <dd>
              <span dir="ltr">{product.sku}</span>
            </dd>
            <dt>{t("category")}</dt>
            <dd>
              <Category category={product.category} currency={currency} />
            </dd>
            <dt>{t("options")}</dt>
            <dd>
              <Options product={product} currency={currency} />
            </dd>
            <dt>{t("price")}</dt>
            <dd>
              <Price product={product} currency={currency} />
            </dd>
            <dt>{tDiscount("title")}</dt>
            <dd>
              <Discount product={product} />
            </dd>
            <dt>{t("featured")}</dt>
            <dd>{t(product.isFeatured ? "yes" : "no")}</dd>
            <dt>{t("order")}</dt>
            <dd>{product.displayOrder}</dd>
          </dl>
        </div>
      )}
    />
  );
}
