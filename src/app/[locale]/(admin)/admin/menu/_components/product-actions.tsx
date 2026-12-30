import { Archive, BadgeCheck, Globe, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { hasOwnPrice } from "@/shared/_schemas/admin-products.schema";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductActionsProps } from "../_types/products.types";

// Confirming the price and publishing are two separate decisions.
// The server checks all of this again
export function ProductActions({
  product,
  currency,
  onAction,
  action,
  isSaving,
  isDirty,
}: ProductActionsProps) {
  const t = useTranslations("Admin.Products.Actions");
  const { getName, getPrice } = useProductFormat(currency);
  const price = getPrice(product);
  const isPublished = product.status === "PUBLISHED";
  const needsVerification = hasOwnPrice(product.kind) && !product.priceVerified;
  const isBusy = isSaving || !!action;

  function getNote() {
    // They work on what is saved, not on what is typed
    if (isDirty) return t("saveFirst");
    if (needsVerification && !price) return t("needsPrice");
    if (needsVerification) return t(isPublished ? "priceNote" : "needsVerification");
    if (!isPublished && !hasOwnPrice(product.kind)) return t("needsOptions");
    if (!product.category.isActive) return t("categoryNote");
    return isPublished && !product.isAvailable ? t("unavailableNote") : null;
  }
  const note = getNote();

  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      {note && <p className="text-[0.8125rem] leading-5 text-muted-foreground">{note}</p>}

      {needsVerification && price && (
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-11 py-2 whitespace-normal"
          loading={action === "verify-price"}
          disabled={isBusy || isDirty}
          // Keeps the keyboard focus while it works
          focusableWhenDisabled={action === "verify-price"}
          onClick={() => onAction("verify-price")}
        >
          <BadgeCheck aria-hidden="true" />
          {/* The admin sees the exact price they confirm */}
          {t("verify-price", { price })}
        </Button>
      )}

      {!isPublished && hasOwnPrice(product.kind) && (
        <Button
          type="button"
          loading={action === "publish"}
          disabled={isBusy || isDirty || needsVerification || !product.category.isActive}
          focusableWhenDisabled={action === "publish"}
          onClick={() => onAction("publish")}
        >
          <Globe aria-hidden="true" />
          {t("publish")}
        </Button>
      )}

      <AlertDialog>
        <AlertDialogTrigger
          disabled={isBusy}
          render={
            <Button
              type="button"
              variant="outline"
              className="border-destructive text-destructive"
              loading={action === "archive"}
              focusableWhenDisabled={action === "archive"}
            />
          }
        >
          <Archive aria-hidden="true" />
          {t("archive")}
        </AlertDialogTrigger>
        <AlertDialogContent className="max-w-[calc(100%-2rem)]! gap-5 p-6 sm:max-w-lg!">
          <AlertDialogTitle className="text-xl leading-8 md:text-[1.375rem]">
            {t("archiveTitle")}
          </AlertDialogTitle>
          <Alert variant="warning" role="note">
            <TriangleAlert aria-hidden="true" />
            <AlertTitle className="wrap-anywhere">
              {t("archiveWarning", { name: getName(product) })}
            </AlertTitle>
            <AlertDescription>{t("archiveText")}</AlertDescription>
          </Alert>
          {product.extraForCount > 0 && (
            <AlertDialogDescription className="text-start">
              {t("archiveExtras", { count: product.extraForCount })}
            </AlertDialogDescription>
          )}
          <div className="flex flex-wrap gap-3">
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogCancel
              render={<Button variant="outline" className="border-destructive text-destructive" />}
              onClick={() => onAction("archive")}
            >
              {t("confirmArchive")}
            </AlertDialogCancel>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
