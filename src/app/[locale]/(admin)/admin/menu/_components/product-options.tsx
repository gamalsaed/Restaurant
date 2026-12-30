import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { Controller, useFieldArray, useFormState, useWatch } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maxChoices } from "@/shared/_schemas/admin-products.schema";
import { ErrorField } from "@/shared/components/error-field";
import { OptionLabel } from "@/shared/components/option-label";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductOptionsProps } from "../_types/products.types";
import { isSamePrice } from "../_utils/products.utils";
import { ConfirmDialog } from "./confirm-dialog";

// The usual breads, one click each
const breads = [
  { nameAr: "فينو", nameEn: "Fino" },
  { nameAr: "كيزر", nameEn: "Kaiser" },
  { nameAr: "بلدي", nameEn: "Baladi" },
];

// The breads or sizes of a product. Everything here waits for the form's own save buttons
export function ProductOptions({ control, product, currency }: ProductOptionsProps) {
  const t = useTranslations("Admin.Products.Options");
  const { getName } = useProductFormat(currency);
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  // The rows have a saved id of their own, so the library's goes under another name
  const { fields, append, remove, move } = useFieldArray({ control, name: "variants", keyName: "key" });
  const { errors } = useFormState({ control, name: "variants" });
  const values = useWatch({ control, name: "variants" });
  const kind = useWatch({ control, name: "kind" });
  const group = kind === "SANDWICH" || kind === "PLATE" ? kind : "OTHER";

  const newBreads = group === "SANDWICH" ? breads.filter(({ nameAr }) => !values.some((row) => row?.nameAr?.trim() === nameAr)) : [];

  const archived = product?.variants.filter((saved) => !fields.some((field) => field.id === saved.id)) ?? [];

  function moveRow(from: number, to: number) {
    move(from, to);
    // The row moves in the page and the browser drops its focus, so give it back
    const direction = to < from ? "up" : "down";
    requestAnimationFrame(() =>
      list.current?.children[to]?.querySelector<HTMLElement>(`[data-move=${direction}]`)?.focus(),
    );
  }

  function removeRow(index: number) {
    remove(index);
    // After the dialog gives the focus back to a button that is gone
    setTimeout(() => addButton.current?.focus());
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="font-bold">{t(`titles.${group}`)}</h3>
        <p className="text-xs text-muted-foreground">{t("hint")}</p>
      </div>

      {fields.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul ref={list} className="flex flex-col gap-3">
          {fields.map((field, index) => {
            const value = values[index];
            const saved = product?.variants.find((choice) => choice.id === field.id);
            const name = value?.nameAr?.trim() || t("position", { position: index + 1 });
            const isVerified = saved?.priceVerified && isSamePrice(value?.price, saved.price);
            const error = errors.variants?.[index];
            const getProps = (child: "nameAr" | "nameEn" | "price") => ({
              id: `${id}-${field.key}-${child}`,
              ...control.register(`variants.${index}.${child}`),
              autoComplete: "off",
              isError: !!error?.[child],
              "aria-describedby": error?.[child] ? `${id}-${field.key}-${child}-error` : undefined,
            });

            const removeButton = (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="border-destructive text-destructive"
                aria-label={t(saved ? "archive" : "remove", { name })}
                onClick={saved ? undefined : () => removeRow(index)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            );

            return (
              <li key={field.key} className="flex flex-col gap-3 rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold">{t("position", { position: index + 1 })}</span>
                    {value?.price?.trim() && (
                      <Badge variant={isVerified ? "success" : "warning"}>
                        {t(isVerified ? "verified" : "unverified")}
                      </Badge>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      data-move="up"
                      aria-label={t("moveUp", { name })}
                      disabled={index === 0}
                      focusableWhenDisabled
                      className="aria-disabled:opacity-50"
                      onClick={() => moveRow(index, index - 1)}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      data-move="down"
                      aria-label={t("moveDown", { name })}
                      disabled={index === fields.length - 1}
                      focusableWhenDisabled
                      className="aria-disabled:opacity-50"
                      onClick={() => moveRow(index, index + 1)}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    {saved ? (
                      <ConfirmDialog
                        trigger={removeButton}
                        title={t("archiveTitle", { name: getName(saved) })}
                        text={t("archiveText")}
                        confirm={t("confirmArchive")}
                        cancel={t("cancel")}
                        onConfirm={() => removeRow(index)}
                      />
                    ) : (
                      removeButton
                    )}
                  </div>
                </div>

                <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_8rem_auto]">
                  {(["nameAr", "nameEn", "price"] as const).map((child) => (
                    <div key={child} className="flex min-w-0 flex-col gap-1.5">
                      <Label htmlFor={`${id}-${field.key}-${child}`}>{t(child, { currency })}</Label>
                      <Input
                        {...getProps(child)}
                        dir={child === "nameAr" ? "rtl" : "ltr"}
                        inputMode={child === "price" ? "decimal" : undefined}
                        className={child === "price" ? "rtl:text-right" : undefined}
                        aria-required={child === "nameAr"}
                      />
                      <ErrorField id={`${id}-${field.key}-${child}-error`} error={error?.[child]} />
                    </div>
                  ))}
                  <Controller
                    control={control}
                    name={`variants.${index}.isAvailable`}
                    render={({ field: { ref, value: isAvailable, onChange, ...rest } }) => (
                      <OptionLabel className="sm:mt-6.5">
                        <Checkbox {...rest} inputRef={ref} checked={isAvailable} onCheckedChange={onChange} />
                        {t("available")}
                      </OptionLabel>
                    )}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {newBreads.length > 0 && fields.length < maxChoices && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">{t("suggestions")}</span>
          {newBreads.map((bread) => (
            <Button
              key={bread.nameAr}
              type="button"
              variant="secondary"
              className="min-w-0"
              aria-label={t("addBread", { name: getName(bread) })}
              // Only the price is missing, so continue there
              onClick={() =>
                append({ ...bread, price: "", isAvailable: true }, { focusName: `variants.${fields.length}.price` })
              }
            >
              <Plus aria-hidden="true" />
              {getName(bread)}
            </Button>
          ))}
        </div>
      )}
      {archived.length > 0 && (
        <p role="status" className="text-xs text-muted-foreground">
          {t("willArchive", { names: archived.map(getName).join("، ") })}
        </p>
      )}
      <Button
        ref={addButton}
        type="button"
        variant="outline"
        className="self-start"
        disabled={fields.length >= maxChoices}
        onClick={() => append({ nameAr: "", nameEn: "", price: "", isAvailable: true })}
      >
        <Plus aria-hidden="true" />
        {t("add")}
      </Button>
    </div>
  );
}
