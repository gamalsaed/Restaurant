import { Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { OptionLabel } from "@/shared/components/option-label";
import { useProductFormat } from "../_hooks/use-product-format";
import { useExtras } from "../_hooks/use-products";
import type { ProductExtrasProps } from "../_types/products.types";
import { ProductExtraDialog } from "./product-extra-dialog";
import { ProductExtrasOrder } from "./product-extras-order";

// Links add-ons to the product. An add-on is shared, so adding or changing one is saved on its own, in a window
export function ProductExtras({ value, onChange, product, userId, currency }: ProductExtrasProps) {
  const t = useTranslations("Admin.Products.Extras");
  const { getName, formatPrice } = useProductFormat(currency);
  const extras = useExtras(userId);
  // The add-on in the window. Without an id it's a new one
  const [dialog, setDialog] = useState<{ id?: string }>();
  // Next.js keeps this page when the admin leaves, so close it for next time
  useLayoutEffect(() => () => setDialog(undefined), []);

  // The linked ones stay here even when they can't be picked anymore.
  // The list is newer than the product, a name or a price may have just changed
  const linked = (product?.extras ?? []).map((extra) => extras.data?.data.find(({ id }) => id === extra.id) ?? extra);
  const others = extras.data?.data.filter(({ id }) => id !== product?.id && !linked.some((extra) => extra.id === id));
  const options = [...linked, ...(others ?? [])];
  const selected = value.flatMap((id) => options.find((extra) => extra.id === id) ?? []);

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-t pt-5">
      <legend className="float-start font-bold">{t("title")}</legend>
      <p className="clear-both text-xs text-muted-foreground">{t("hint")}</p>

      {extras.isPending && <Skeleton className="h-11 rounded-lg" />}
      {extras.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
          {t("error")}
          <Button type="button" variant="outline" size="xs" loading={extras.isFetching} onClick={() => extras.refetch()}>
            {t("retry")}
          </Button>
        </div>
      )}
      {extras.data && options.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}

      {options.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((extra) => (
            <div key={extra.id} className="flex gap-2">
              <OptionLabel className="min-w-0 flex-1">
                <Checkbox
                  checked={value.includes(extra.id)}
                  onCheckedChange={(isChecked) =>
                    onChange(isChecked ? [...value, extra.id] : value.filter((id) => id !== extra.id))
                  }
                />
                <span className="min-w-0 flex-1 wrap-anywhere">{getName(extra)}</span>
                {!extra.isReady && <Badge variant="warning">{t("notReady")}</Badge>}
                <span className="text-muted-foreground">
                  {extra.price ? formatPrice(Number(extra.price)) : t("unknownPrice")}
                </span>
              </OptionLabel>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-auto min-h-11"
                aria-label={t("edit", { name: getName(extra) })}
                onClick={() => setDialog({ id: extra.id })}
              >
                <Pencil aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <Button type="button" variant="outline" className="self-start" onClick={() => setDialog({})}>
        <Plus aria-hidden="true" />
        {t("add")}
      </Button>
      {dialog && (
        <ProductExtraDialog
          extraId={dialog.id}
          exampleId={options[0]?.id}
          userId={userId}
          currency={currency}
          productId={product?.id}
          onPick={(id) => !value.includes(id) && onChange([...value, id])}
          onClose={() => setDialog(undefined)}
        />
      )}

      {selected.length > 1 && (
        <ProductExtrasOrder
          items={selected.map((extra) => ({ id: extra.id, name: getName(extra) }))}
          onChange={onChange}
        />
      )}
    </fieldset>
  );
}
