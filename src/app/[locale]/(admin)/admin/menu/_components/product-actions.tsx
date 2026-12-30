import { Archive, BadgeCheck, TriangleAlert } from "lucide-react";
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
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductActionsProps } from "../_types/products.types";
import { getOffers } from "../_utils/products.utils";

// What works on the saved product, apart from the form.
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
  const { getName, getPrice, formatPrice } = useProductFormat(currency);
  const isPublished = product.status === "PUBLISHED";
  const offers = getOffers(product);
  // A draft gets its prices confirmed when it's published
  const needsVerification = isPublished && offers.some(({ priceVerified }) => !priceVerified);
  const hasAllPrices = offers.every(({ price }) => price && Number(price) > 0);
  const unverified = product.pricingType === "VARIANT" ? product.variants.filter((choice) => choice.isAvailable && !choice.priceVerified) : [];
  const isBusy = isSaving || !!action;

  function getNote() {
    // They work on what is saved, not on what is typed
    if (needsVerification && isDirty) return t("saveFirst");
    if (needsVerification) return t(hasAllPrices ? "priceNote" : "needsPrice");
    if (isPublished && !product.category.isActive) return t("categoryNote");
    return isPublished && !product.isAvailable ? t("unavailableNote") : null;
  }
  const note = getNote();

  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      {note && <p className="text-[0.8125rem] leading-5 text-muted-foreground">{note}</p>}

      {needsVerification && unverified.length > 0 && (
        <ul className="text-[0.8125rem] leading-5 font-bold">
          {unverified.map((choice) => (
            <li key={choice.id} className="wrap-anywhere">
              {getName(choice)}: {choice.price ? formatPrice(Number(choice.price)) : t("unknownPrice")}
            </li>
          ))}
        </ul>
      )}
      {needsVerification && hasAllPrices && (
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
          {unverified.length > 0 ? t("verifyChoices") : t("verify-price", { price: getPrice(product) ?? "" })}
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
