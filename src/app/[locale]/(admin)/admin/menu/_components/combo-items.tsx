import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useState } from "react";
import { type Control, useWatch } from "react-hook-form";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { type ProductData, type ProductInput, toLatinDigits } from "@/shared/_schemas/admin-products.schema";
import { maxComboLines, maxComboQuantity } from "@/shared/_utils/combo.utils";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ComboItemsProps, ComboLine } from "../_types/products.types";
import { ComboItemPicker } from "./combo-item-picker";
import { ProductExtrasOrder } from "./product-extras-order";

const getKey = ({ productId, variantId }: { productId: string; variantId?: string | null }) =>
  JSON.stringify([productId, variantId ?? null]);

// What is inside the combo, and what the same things cost one by one
export function ComboItems({ value, onChange, components, control, userId, product, currency }: ComboItemsProps) {
  const t = useTranslations("Admin.Products.Combo");
  const { getName, formatPrice } = useProductFormat(currency);
  const [isPicking, setIsPicking] = useState(false);
  // Next.js keeps this page when the admin leaves, so close it for next time
  useLayoutEffect(() => () => setIsPicking(false), []);

  function getLineName({ product, variantId }: ComboLine) {
    if (!product) return "…";
    const choice = product.variants.find(({ id }) => id === variantId);
    return choice ? `${getName(product)} · ${getName(choice)}` : getName(product);
  }

  const change = (key: string, quantity: number) =>
    onChange(value.map((item) => (getKey(item) === key ? { ...item, quantity } : item)));

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-t pt-5">
      <legend className="float-start font-bold">{t("items")}</legend>
      <p className="clear-both text-xs text-muted-foreground">{t("itemsHint")}</p>

      {value.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}
      {value.length > 0 && (
        <ul className="flex flex-col gap-2">
          {components.lines.map((line) => {
            const key = getKey(line);
            const name = getLineName(line);
            const isValid = Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= maxComboQuantity;
            return (
              <li key={key} className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                <div className="min-w-40 flex-1">
                  {line.product ? <p className="font-bold wrap-anywhere">{name}</p> : <Skeleton className="h-5 w-32" />}
                  {line.product && (
                    <p className="text-xs text-muted-foreground">
                      {line.price === null ? t("unknownPrice") : t("unitPrice", { price: formatPrice(line.price) })}
                    </p>
                  )}
                  {line.problem && (
                    <Badge variant="warning" className="mt-1 h-auto whitespace-normal">
                      {t(`problems.${line.problem}`)}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 max-sm:w-full">
                  <Input
                    type="number"
                    min={1}
                    max={maxComboQuantity}
                    step={1}
                    inputMode="numeric"
                    value={Number.isNaN(line.quantity) ? "" : line.quantity}
                    onChange={(event) => change(key, event.target.valueAsNumber)}
                    aria-label={t("quantity", { name })}
                    isError={!isValid}
                    className="w-20"
                  />
                  <span className="min-w-20 text-end font-bold">
                    {line.price !== null && isValid && formatPrice(line.price * line.quantity)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("remove", { name })}
                    onClick={() => onChange(value.filter((item) => getKey(item) !== key))}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {components.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
          {t("loadError")}
          <Button type="button" variant="outline" size="xs" onClick={components.refetch}>
            {t("retry")}
          </Button>
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        className="self-start"
        disabled={value.length >= maxComboLines}
        onClick={() => setIsPicking(true)}
      >
        <Plus aria-hidden="true" />
        {t("addItem")}
      </Button>
      {isPicking && (
        <ComboItemPicker
          value={value}
          onAdd={(item) => {
            const key = getKey(item);
            const line = value.find((item) => getKey(item) === key);
            if (line) change(key, Math.min((line.quantity || 0) + 1, maxComboQuantity));
            else onChange([...value, item]);
          }}
          comboId={product?.id}
          isPublished={product?.status === "PUBLISHED"}
          userId={userId}
          currency={currency}
          onClose={() => setIsPicking(false)}
        />
      )}

      {value.length > 1 && (
        <ProductExtrasOrder
          title={t("order")}
          items={components.lines.map((line) => ({ id: getKey(line), name: getLineName(line) }))}
          onChange={(keys) => onChange(keys.flatMap((key) => value.find((item) => getKey(item) === key) ?? []))}
        />
      )}
      {value.length > 0 && <Totals control={control} total={components.total} currency={currency} />}
    </fieldset>
  );
}

// Apart, because it follows the price while it's typed
function Totals({ control, total, currency }: {
  control: Control<ProductInput, unknown, ProductData>;
  total: number | null | undefined;
  currency: string;
}) {
  const t = useTranslations("Admin.Products.Combo");
  const { formatPrice } = useProductFormat(currency);
  const price = Number(toLatinDigits(useWatch({ control, name: "basePrice" })?.trim() ?? ""));
  if (total === undefined) return <Skeleton className="h-16 rounded-lg" />;

  const saving = total !== null && price > 0 && Number.isFinite(total) ? total - price : null;
  return (
    <div role="status" className="flex flex-col gap-2">
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg border bg-background p-3 text-sm">
        <dt>{t("total")}</dt>
        <dd className="font-bold">
          {total === null ? t("unknownPrice") : Number.isFinite(total) ? formatPrice(total) : "—"}
        </dd>
        {saving !== null && saving >= 0 && (
          <>
            <dt>{t("saving")}</dt>
            <dd className="font-bold">{formatPrice(saving)}</dd>
          </>
        )}
      </dl>
      {saving !== null && saving < 0 && (
        <Alert variant="warning" role="note">
          <AlertTitle>{t("moreThanTotal", { amount: formatPrice(-saving) })}</AlertTitle>
        </Alert>
      )}
    </div>
  );
}
