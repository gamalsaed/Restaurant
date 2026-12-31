import { cn } from "cn";
import { Check, Globe, Info, TriangleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useWatch } from "react-hook-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link, useRouter } from "@/i18n/navigation";
import type { ProductInput } from "@/shared/_schemas/admin-products.schema";
import { ErrorBox } from "@/shared/components/error-box";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductSaveProps, RequiredField } from "../_types/products.types";
import { confirmPrices, getProblem, getRequired, hasInput } from "../_utils/products.utils";
import { ConfirmDialog } from "./confirm-dialog";

// Loading the product again is the only way out of these
const reloadCodes = ["PRODUCT_CHANGED", "PRODUCT_ARCHIVED", "PRODUCT_KIND_LOCKED", "CHOICES_CHANGED", "COMBO_STATE_CHANGED"];

// The save buttons, and what each of them is going to do.
// Apart from the form, because it reads every key the admin types
export function ProductSave({
  control,
  validate,
  product,
  currency,
  listHref,
  initial,
  hasPhoto,
  isCategoryActive,
  saving,
  isBusy,
  onSave,
  error,
  onReload,
  isReloading,
}: ProductSaveProps) {
  const t = useTranslations("Admin.Products.Save");
  const tProblems = useTranslations("Admin.Products.Problems");
  const { getName, formatPrice } = useProductFormat(currency);
  const format = useFormatter();
  const router = useRouter();

  const values = useWatch({ control }) as ProductInput;
  const { data, invalid } = validate(values);
  const isPublished = product?.status === "PUBLISHED";
  const hasChanges = hasPhoto || hasInput(values, product, initial);
  const required = getRequired(values, invalid, isCategoryActive(values.categoryId), product);

  function getLabel({ field, index }: RequiredField) {
    if (index === undefined) return t(`required.${field}`);
    const name = values.variants[index].nameAr.trim() || t("choice", { position: index + 1 });
    return t(`required.${field}`, { name });
  }

  // The exact prices this save stands behind, for a product customers already see
  const confirmed = isPublished && data ? confirmPrices(data, product) : undefined;
  const confirmedPrices = [
    ...(confirmed?.confirmedPrice ? [formatPrice(Number(confirmed.confirmedPrice))] : []),
    ...(confirmed?.variants.flatMap((choice) =>
      choice.confirmedPrice ? [`${getName(choice)} ${formatPrice(Number(choice.confirmedPrice))}`] : [],
    ) ?? []),
  ];

  const problem = error && getProblem(error);
  const buttonClass = "h-auto min-h-11 max-w-full py-2 whitespace-normal max-sm:w-full";

  return (
    <Card className="gap-4 p-4 md:p-6">
      <Alert variant={isPublished ? "info" : "warning"} role="note">
        {isPublished ? <Info aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
        <AlertTitle>{t(isPublished ? "publishedTitle" : "draftTitle")}</AlertTitle>
        <AlertDescription>{t(isPublished ? "publishedText" : "draftText")}</AlertDescription>
      </Alert>

      <div role="status" className="flex flex-col gap-1.5 text-[0.8125rem] leading-5 empty:hidden">
        {required.length > 0 && (
          <p className="font-bold wrap-anywhere">
            {t(isPublished ? "requiredToSave" : "requiredToPublish", { fields: format.list(required.map(getLabel)) })}
          </p>
        )}
        {confirmedPrices.length > 0 && (
          <p className="font-bold wrap-anywhere">{t("confirming", { prices: format.list(confirmedPrices) })}</p>
        )}
        {!values.isAvailable && <p className="text-muted-foreground">{t("unavailable")}</p>}
        {values.isAvailable && values.categoryId && !isCategoryActive(values.categoryId) && (
          <p className="text-muted-foreground">{t("categoryOff")}</p>
        )}
      </div>

      <ErrorBox error={problem && tProblems(problem)} />
      <div className="flex flex-wrap gap-3">
        <Button
          // Enter saves a draft. It never publishes or confirms a price
          type={isPublished ? "button" : "submit"}
          variant={isPublished ? "default" : "outline"}
          loading={saving === "save"}
          disabled={isBusy || !hasChanges || (isPublished && required.length > 0)}
          // Keeps the keyboard focus here, to try again if saving fails
          focusableWhenDisabled={saving === "save"}
          onClick={isPublished ? () => onSave(false) : undefined}
          className={buttonClass}
        >
          {saving !== "save" && <Check aria-hidden="true" />}
          {t(isPublished ? "save" : "saveDraft")}
        </Button>
        {!isPublished && (
          <Button
            type="button"
            loading={saving === "publish"}
            disabled={isBusy || required.length > 0}
            focusableWhenDisabled={saving === "publish"}
            onClick={() => onSave(true)}
            className={buttonClass}
          >
            {saving !== "publish" && <Globe aria-hidden="true" />}
            {t("publish")}
          </Button>
        )}
        {hasChanges ? (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="outline" disabled={isBusy} className={buttonClass}>
                {t("cancel")}
              </Button>
            }
            title={t("discardTitle")}
            text={t("discardText")}
            confirm={t("discard")}
            cancel={t("keepEditing")}
            onConfirm={() => router.push(listHref)}
          />
        ) : (
          <Link href={listHref} className={cn(buttonVariants({ variant: "outline" }), buttonClass)}>
            {t("cancel")}
          </Link>
        )}
        {problem && reloadCodes.includes(problem) && (
          <Button type="button" variant="outline" loading={isReloading} focusableWhenDisabled onClick={onReload}>
            {tProblems("reload")}
          </Button>
        )}
      </div>
    </Card>
  );
}
