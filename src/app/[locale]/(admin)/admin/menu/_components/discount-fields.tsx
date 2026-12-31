import { Trash2, Undo2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useState } from "react";
import {
  applyDiscount,
  getDiscountStatus,
} from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toLatinDigits } from "@/shared/_schemas/admin-products.schema";
import type { AdminProduct } from "@/shared/_types/admin-products.types";
import { OptionLabel } from "@/shared/components/option-label";
import { useProductFormat } from "../_hooks/use-product-format";
import type { DiscountFieldsProps } from "../_types/products.types";
import { isNewDiscountValid } from "../_utils/products.utils";

const statusVariants = { ACTIVE: "success", UPCOMING: "warning", EXPIRED: "neutral" } as const;

const toDate = (date: string | null) => (date ? new Date(date) : null);

// Whether the saved discount is on now, and its dates if it has any
export function DiscountStatus({ product, showDates = true }: { product: AdminProduct; showDates?: boolean }) {
  const t = useTranslations("Admin.Products.Discount");
  const format = useFormatter();
  const [now] = useState(() => Date.now());
  const { discountPercent, discountStartsAt, discountEndsAt } = product;
  if (discountPercent === null) return null;

  const status = getDiscountStatus(toDate(discountStartsAt), toDate(discountEndsAt), now);
  const show = (date: string) => format.dateTime(new Date(date), { dateStyle: "medium", timeStyle: "short" });
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge variant={statusVariants[status]}>{t(`status.${status}`, { percent: discountPercent })}</Badge>
      {showDates && discountStartsAt && <span className="text-xs text-muted-foreground">{t("from", { date: show(discountStartsAt) })}</span>}
      {showDates && discountEndsAt && <span className="text-xs text-muted-foreground">{t("until", { date: show(discountEndsAt) })}</span>}
    </span>
  );
}

const parse = (text: string) => (text.trim() ? Number(toLatinDigits(text.trim())) : null);

// The percent, what it does to every price, and the way to remove it.
// The product's form and the discounts page share it
export function DiscountFields({
  value,
  onChange,
  startsNow,
  onStartsNowChange,
  product,
  offers,
  isPerKilo,
  currency,
  canSet = true,
  isDisabled,
  onRemove,
}: DiscountFieldsProps) {
  const t = useTranslations("Admin.Products.Discount");
  const tProducts = useTranslations("Admin.Products");
  const { formatPrice } = useProductFormat(currency);
  const id = useId();
  const [now] = useState(() => Date.now());
  const [typed, setTyped] = useState("");
  // What was typed, until the value changes from somewhere else
  const text = Object.is(parse(typed), value) ? typed : String(value ?? "");

  const saved = product?.discountPercent ?? null;
  const starts = toDate(product?.discountStartsAt ?? null);
  const ends = toDate(product?.discountEndsAt ?? null);
  const hasDates = saved !== null && !!(starts || ends);
  const isRemoving = saved !== null && value === null;
  const isValid = value === null || value === saved || isNewDiscountValid(value);
  const percent = isValid ? value : null;
  const isTooBig = percent !== null && offers.some(({ price }) => price !== null && applyDiscount(price, percent) <= 0);

  function type(next: string) {
    setTyped(next);
    const percent = parse(next);
    onChange(percent);
    // The old period is over, so a new percent would do nothing in it
    const isOver = hasDates && getDiscountStatus(starts, ends, now) === "EXPIRED";
    if (isOver && percent !== saved) onStartsNowChange(true);
  }

  const showPrice = (price: number) => (isPerKilo ? tProducts("perKilo", { price: formatPrice(price) }) : formatPrice(price));

  return (
    <div className="flex flex-col gap-3">
      {product && <DiscountStatus product={product} />}
      {canSet ? (
        <div className="flex max-w-xs flex-col gap-1.5">
          <Label htmlFor={`${id}-percent`}>{t("percent")}</Label>
          <Input
            id={`${id}-percent`}
            value={text}
            onChange={(event) => type(event.target.value)}
            inputMode="numeric"
            dir="ltr"
            className="rtl:text-right"
            autoComplete="off"
            maxLength={10}
            disabled={isDisabled}
            isError={!isValid || isTooBig}
            aria-describedby={`${id}-hint`}
          />
          <p id={`${id}-hint`} role="status" className={isValid && !isTooBig ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>
            {isValid ? t(isTooBig ? "tooBig" : "hint") : t("invalid")}
          </p>
        </div>
      ) : (
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("comboNote")}</p>
      )}

      {canSet && hasDates && !isRemoving && (
        <OptionLabel>
          <Checkbox checked={startsNow} onCheckedChange={onStartsNowChange} disabled={isDisabled} />
          {t("startNow")}
        </OptionLabel>
      )}

      {(percent !== null || isRemoving) && (
        <ul aria-label={t("preview")} className="flex flex-col gap-1.5 rounded-lg border bg-background p-3 text-[0.8125rem] leading-5">
          {offers.map(({ name, price }, index) => (
            <li key={index} className="flex flex-wrap justify-between gap-x-4">
              <span className="min-w-0 wrap-anywhere">{name ?? t("price")}</span>
              {price === null ? (
                <span className="text-muted-foreground">{t("unknownPrice")}</span>
              ) : (
                <span className="flex flex-wrap gap-x-2">
                  {percent !== null && (
                    <span className="text-muted-foreground line-through">
                      <span className="sr-only">{t("before")} </span>
                      {showPrice(price)}
                    </span>
                  )}
                  <span className="font-bold">
                    <span className="sr-only">{t("after")} </span>
                    {showPrice(applyDiscount(price, percent))}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <div role="status" className="text-[0.8125rem] leading-5 font-bold empty:hidden">
        {isRemoving && !onRemove && t("willRemove")}
      </div>
      {isRemoving && !onRemove && (
        <Button type="button" variant="outline" className="self-start" disabled={isDisabled} onClick={() => onChange(saved)}>
          <Undo2 aria-hidden="true" />
          {t("undo")}
        </Button>
      )}
      {(onRemove ? saved !== null : value !== null) && (
        <Button
          type="button"
          variant="outline"
          className="self-start border-destructive text-destructive"
          disabled={isDisabled}
          onClick={() => {
            if (onRemove) return onRemove();
            onChange(null);
            onStartsNowChange(false);
          }}
        >
          <Trash2 aria-hidden="true" />
          {t("remove")}
        </Button>
      )}
    </div>
  );
}
