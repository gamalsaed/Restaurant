import { Check, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBox } from "@/shared/components/error-box";
import { useProductFormat } from "../_hooks/use-product-format";
import { useProduct, useSaveDiscount } from "../_hooks/use-products";
import type { DiscountChange, DiscountSheetProps } from "../_types/products.types";
import { getProblem, isNewDiscountValid } from "../_utils/products.utils";
import { ConfirmDialog } from "./confirm-dialog";
import { DiscountFields } from "./discount-fields";

// The discount of one product, saved right away.
// Give it the product's id as a key, so nothing from another product stays in it
export function DiscountSheet({ productId, userId, currency, onClose }: DiscountSheetProps) {
  const t = useTranslations("Admin.Products.Discount");
  const tProblems = useTranslations("Admin.Products.Problems");
  const isEnglish = useLocale() === "en";
  const { getName } = useProductFormat(currency);
  const opened = useProduct(userId, productId);
  const product = opened.data?.data;
  const { mutateAsync, isPending, error, reset } = useSaveDiscount(userId, product);

  // Undefined until something is typed
  const [typed, setTyped] = useState<number | null>();
  const [startsNow, setStartsNow] = useState(false);
  const [question, setQuestion] = useState<"discard" | "remove">();
  const isSavingRef = useRef(false);

  const saved = product?.discountPercent ?? null;
  const value = typed === undefined ? saved : typed;
  const isDirty = !Object.is(value, saved) || startsNow;
  const canSave = isDirty && value !== null && (value === saved || isNewDiscountValid(value));
  const problem = (error ?? opened.error) && getProblem((error ?? opened.error)!);

  async function save(change: DiscountChange) {
    // Two quick clicks can both arrive before the button is disabled
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    try {
      await mutateAsync(change);
      toast.success(t(change.discountPercent === null ? "removed" : "saved"));
      onClose();
    } catch {
      // The message is under the fields
    } finally {
      isSavingRef.current = false;
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        // Closing now would look like a cancel, but it may still be saved
        if (open || isPending) return;
        if (isDirty) setQuestion("discard");
        else onClose();
      }}
    >
      <SheetContent
        side={isEnglish ? "right" : "left"}
        showCloseButton={false}
        className="overflow-y-auto motion-reduce:transition-none"
      >
        <SheetHeader>
          <SheetTitle className="text-xl leading-8 wrap-anywhere">
            {product ? t("sheetTitle", { name: getName(product) }) : t("title")}
          </SheetTitle>
          <SheetDescription>{t("sheetText")}</SheetDescription>
        </SheetHeader>
        <SheetClose render={<Button variant="outline" size="icon" className="absolute end-5 top-5" />}>
          <X aria-hidden="true" />
          <span className="sr-only">{t("close")}</span>
        </SheetClose>

        <form
          noValidate
          className="flex flex-col gap-5 px-5 pb-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave && !isPending) void save({ discountPercent: value, ...(startsNow && { clearDiscountDates: true }) });
          }}
        >
          {opened.isPending && <Skeleton className="h-48 rounded-lg" />}
          {product && product.kind !== "COMBO" && (
            <p className="text-[0.8125rem] leading-5 text-muted-foreground">
              {t(product.kind === "ADDON" ? "addonHint" : "extrasHint")}
            </p>
          )}
          {product && (
            <DiscountFields
              value={value}
              onChange={setTyped}
              startsNow={startsNow}
              onStartsNowChange={setStartsNow}
              product={product}
              offers={
                product.pricingType === "VARIANT"
                  ? product.variants.map((choice) => ({ name: getName(choice), price: choice.price ? Number(choice.price) : null }))
                  : [{ price: product.basePrice ? Number(product.basePrice) : null }]
              }
              isPerKilo={product.pricingType === "WEIGHT"}
              currency={currency}
              canSet={product.kind !== "COMBO"}
              isDisabled={isPending}
              onRemove={() => setQuestion("remove")}
            />
          )}
          <ErrorBox error={problem && (opened.error && !product ? tProblems("load") : problem === "PRODUCT_CHANGED" ? t("changed") : tProblems(problem))} />
          <div className="flex flex-wrap gap-3">
            {product && product.kind !== "COMBO" && (
              <Button type="submit" loading={isPending} disabled={isPending || !canSave} focusableWhenDisabled={isPending}>
                {!isPending && <Check aria-hidden="true" />}
                {t("save")}
              </Button>
            )}
            {problem && (
              // What is typed stays, only the product under it is loaded again
              <Button
                type="button"
                variant="outline"
                loading={opened.isFetching}
                onClick={async () => {
                  if ((await opened.refetch()).isSuccess) reset();
                }}
              >
                {t("reload")}
              </Button>
            )}
          </div>
        </form>

        <ConfirmDialog
          isOpen={!!question}
          onClose={() => setQuestion(undefined)}
          title={t(question === "remove" ? "removeTitle" : "discardTitle")}
          text={t(question === "remove" ? "removeText" : "discardText")}
          confirm={t(question === "remove" ? "remove" : "discard")}
          cancel={t("keep")}
          onConfirm={() => (question === "remove" ? void save({ discountPercent: null }) : onClose())}
        />
      </SheetContent>
    </Sheet>
  );
}
