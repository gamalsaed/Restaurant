import { useLocale, useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { OrderingNotice } from "@/features/restaurant-availability/_components/ordering-notice";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import type { ReorderReview } from "../_types/reorder.types";

// What won't be the same as last time, asked before anything goes into the cart
export function ReorderDialog({
  review: { result, added },
  onConfirm,
  onCancel,
}: {
  review: ReorderReview;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("OrderTrackingPage.reorder");
  const tSummary = useTranslations("CheckoutPage.summary");
  const tOrders = useTranslations("AccountPage.orders");
  const isEnglish = useLocale() === "en";
  const { isOpen } = useRestaurantAvailability();

  const getName = ({ nameAr, nameEn }: { nameAr: string; nameEn: string | null }) =>
    (isEnglish && nameEn) || nameAr;
  const price = (amount: string) => tSummary("price", { price: Number(amount) });

  const unavailable = [...new Set(result.unavailable.map(getName))];
  // Only for what is really going to be added
  const priceChanges =
    result.priceChanges?.filter(({ itemIndex }) => added.includes(itemIndex)) ?? [];

  return (
    <AlertDialog open onOpenChange={(isOpen) => !isOpen && onCancel()}>
      {/* A long order scrolls inside the dialog on small phones */}
      <AlertDialogContent className="customer-theme max-h-[85dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("confirmDescription")}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex min-w-0 flex-col gap-3 text-sm wrap-anywhere">
          {unavailable.length > 0 && (
            <div>
              <p className="font-bold">{t("notAvailable")}</p>
              <ul className="list-disc ps-5 text-muted-foreground">
                {unavailable.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          )}

          {added.length < result.items.length && <p className="font-bold">{t("overLimit")}</p>}

          {priceChanges.length > 0 && (
            <div>
              <p className="font-bold">{t("priceChanged")}</p>
              <ul className="flex flex-col gap-2">
                {priceChanges.map((change) => {
                  const choices = [
                    (isEnglish && change.variantNameEn) || change.variantNameAr,
                    change.weightGrams && tOrders("weight", { grams: change.weightGrams }),
                  ].filter(Boolean);

                  return (
                    <li key={change.itemIndex}>
                      <p>{tSummary("item", { quantity: change.quantity, name: getName(change) })}</p>
                      {choices.length > 0 && (
                        <p className="text-xs text-muted-foreground">{choices.join(" • ")}</p>
                      )}
                      <p className="flex flex-wrap gap-x-3">
                        <span className="text-muted-foreground">
                          {t("previousPrice", { price: price(change.previousTotal) })}
                        </span>
                        <span className="font-bold">
                          {t("currentPrice", { price: price(change.currentTotal) })}
                        </span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <OrderingNotice />

        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={!isOpen}>
            {t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
