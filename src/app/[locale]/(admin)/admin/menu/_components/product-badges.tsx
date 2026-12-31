import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { AdminProduct } from "@/shared/_types/admin-products.types";
import { getPriceSummary } from "../_utils/products.utils";

const statuses = {
  DRAFT: { variant: "neutral", label: "draft" },
  PUBLISHED: { variant: "success", label: "published" },
  ARCHIVED: { variant: "error", label: "archived" },
} as const;

// A published product can still be unavailable, so they are two badges
export function ProductStatusBadges({ product }: { product: AdminProduct }) {
  const t = useTranslations("Admin.Products.Badges");
  const { variant, label } = statuses[product.status];

  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge variant={variant}>{t(label)}</Badge>
      {product.comboStop && product.status === "PUBLISHED" && <Badge variant="warning">{t("comboStopped")}</Badge>}
      {!product.isAvailable && <Badge variant="outline">{t("unavailable")}</Badge>}
    </span>
  );
}

export function ProductPriceBadge({ product }: { product: AdminProduct }) {
  const t = useTranslations("Admin.Products.Badges");
  return getPriceSummary(product).isVerified ? (
    <Badge variant="success">{t("priceVerified")}</Badge>
  ) : (
    <Badge variant="warning">{t("pricePending")}</Badge>
  );
}
