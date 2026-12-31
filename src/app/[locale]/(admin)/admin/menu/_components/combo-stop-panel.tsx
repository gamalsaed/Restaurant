import { Pause, Play, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductActionsProps } from "../_types/products.types";

// Why the combo is off the menu, and the only buttons that start it again.
// Saving the form never does
export function ComboStopPanel({ product, currency, onAction, action, isSaving, isDirty }: ProductActionsProps) {
  const t = useTranslations("Admin.Products.ComboStop");
  const tProblems = useTranslations("Admin.Products.Combo.problems");
  const { getName } = useProductFormat(currency);

  const missing = product.comboItems.filter(({ problem }) => problem);
  const isOnSale = product.status === "PUBLISHED" && product.isAvailable;
  if (!isOnSale || (!product.comboStop && missing.length === 0)) return null;

  // Something may be missing already without a recorded stop. Customers don't get it either way
  const state = missing.length > 0 && product.comboStop !== "KEPT_OFF" ? "BLOCKED" : (product.comboStop ?? "BLOCKED");
  const canStart = missing.length === 0 && state !== "BLOCKED";
  const isBusy = isSaving || !!action;

  return (
    <Alert variant="warning" role="note" className="xl:col-span-2">
      <TriangleAlert aria-hidden="true" />
      <AlertTitle>{t(`${state}.title`)}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <p>{t(`${state}.text`)}</p>
        {missing.length > 0 && (
          <ul className="list-disc ps-5">
            {missing.map((item) => (
              <li key={`${item.productId} ${item.variantId}`} className="wrap-anywhere">
                <bdi>{getName(item)}</bdi>
                {item.variantNameAr && (
                  <>
                    {" · "}
                    <bdi>{getName({ nameAr: item.variantNameAr, nameEn: item.variantNameEn })}</bdi>
                  </>
                )}
                {": "}
                {item.problem && tProblems(item.problem)}
              </li>
            ))}
          </ul>
        )}
        {canStart && isDirty && <p className="font-bold">{t("saveFirst")}</p>}
        {canStart && (
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              loading={action === "reactivate"}
              disabled={isBusy || isDirty}
              focusableWhenDisabled={action === "reactivate"}
              onClick={() => onAction("reactivate")}
            >
              {action !== "reactivate" && <Play aria-hidden="true" />}
              {t("reactivate")}
            </Button>
            {state === "READY" && (
              <Button
                type="button"
                variant="outline"
                loading={action === "keep-off"}
                disabled={isBusy || isDirty}
                focusableWhenDisabled={action === "keep-off"}
                onClick={() => onAction("keep-off")}
              >
                {action !== "keep-off" && <Pause aria-hidden="true" />}
                {t("keepOff")}
              </Button>
            )}
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}
