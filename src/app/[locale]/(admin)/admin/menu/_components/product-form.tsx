import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  buildProductSchema,
  hasOwnPrice,
  type ProductData,
  type ProductInput,
  productKinds,
} from "@/shared/_schemas/admin-products.schema";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import type { ProductKind } from "@/shared/_types/admin-products.types";
import { ErrorField } from "@/shared/components/error-field";
import { OptionLabel } from "@/shared/components/option-label";
import { CreateCategoryDialog } from "../../categories/_components/create-category-dialog";
import { useCategories } from "../../categories/_hooks/use-categories";
import { useComboComponents } from "../_hooks/use-combo-components";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductFormProps } from "../_types/products.types";
import { getFormValues, isBlankChoice } from "../_utils/products.utils";
import { ComboItems } from "./combo-items";
import { ComboStopPanel } from "./combo-stop-panel";
import { ConfirmDialog } from "./confirm-dialog";
import { ProductActions } from "./product-actions";
import { ProductDiscount } from "./product-discount";
import { ProductExtras } from "./product-extras";
import { ProductImage } from "./product-image";
import { ProductOptions } from "./product-options";
import { ProductSave } from "./product-save";

export function ProductForm({
  product,
  userId,
  currency,
  combosCategory,
  isCombo,
  listHref,
  onSave,
  saving,
  onAction,
  action,
  error,
  onReload,
  isReloading,
}: ProductFormProps) {
  const t = useTranslations("Admin.Products.Form");
  const tKinds = useTranslations("Admin.Products.kinds");
  const { getName } = useProductFormat(currency);
  const id = useId();
  const categories = useCategories(userId);

  const schema = buildProductSchema(
    {
      nameArRequired: t("nameArRequired"),
      categoryRequired: t("categoryRequired"),
      tooLong: (max) => t("tooLong", { max }),
      invalidText: t("invalidText"),
      invalidImage: t("invalidImage"),
      invalidPrice: t("invalidPrice"),
      invalidOrder: t("invalidOrder"),
      invalidDiscount: t("invalidDiscount"),
      invalidQuantity: t("invalidQuantity"),
      choiceNameRequired: t("choiceNameRequired"),
      choiceNameRepeated: t("choiceNameRepeated"),
    },
    product?.imageUrl,
    product?.basePrice,
    product?.variants,
    product?.discountPercent,
  );
  const newComboCategory = isCombo && !product ? combosCategory?.id : undefined;
  const initial = getFormValues(product, newComboCategory);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProductInput, unknown, ProductData>({
    resolver: zodResolver(schema),
    defaultValues: initial,
  });

  const [photo, setPhoto] = useState<Blob>();
  // The type that waits for a yes, because it clears something the admin entered
  const [nextKind, setNextKind] = useState<ProductKind>();

  // After a save or a reload, the form shows what the server has now
  const [shown, setShown] = useState(product);
  if (shown !== product) {
    setShown(product);
    setPhoto(undefined);
  }
  useEffect(() => reset(getFormValues(product, newComboCategory)), [product, newComboCategory, reset]);

  const [kind, imageUrl, comboItems] = useWatch({ control, name: ["kind", "imageUrl", "comboItems"] });
  const components = useComboComponents(userId, comboItems);
  const canChangeKind = product?.canChangeKind ?? true;
  const kinds = productKinds.filter((value) => value !== "COMBO" && (value !== "OTHER" || product?.kind === "OTHER"));

  // The product can stay in a category that was turned off, but nothing new goes there
  const [added, setAdded] = useState<AdminCategory>();
  const listed = categories.data?.data ?? [];
  // One that was just added from here shows right away, before the list loads again
  const all = !added || listed.some(({ id }) => id === added.id) ? listed : [...listed, added];
  const active = all.filter(({ isActive }) => isActive);
  const current = product?.category ?? (isCombo ? combosCategory : undefined);
  // Only combos go in the combos category, but what was there before can stay
  const others = active.filter(({ id }) => id !== combosCategory?.id);
  const options = !current || others.some((category) => category.id === current.id) ? others : [current, ...others];
  const categoryItems = options.map((category) => ({
    value: category.id,
    label: category.isActive ? getName(category) : t("categoryOff", { name: getName(category) }),
  }));

  // The categories may still be loading, the saved one is enough until then
  const isCategoryActive = (categoryId: string) =>
    categories.data
      ? active.some((category) => category.id === categoryId)
      : !!current?.isActive && current.id === categoryId;

  function validate(values: ProductInput) {
    const { data, error: failure } = schema.safeParse(values);
    return { data, invalid: failure?.issues.map(({ path }) => path) ?? [] };
  }

  const save = (isPublishing: boolean) =>
    handleSubmit((data) => onSave({ data, photo, isPublishing, comboTotal: components.total }));

  function changeKind(next: ProductKind) {
    setValue("kind", next, { shouldDirty: true });
    // These fields go away, and a wrong value in them would block saving
    if (!hasOwnPrice(next)) setValue("basePrice", "", { shouldValidate: true, shouldDirty: true });
    else setValue("variants", [], { shouldValidate: true, shouldDirty: true });
    if (next === "ADDON") setValue("extraIds", [], { shouldDirty: true });
  }

  function askToChangeKind(next: ProductKind) {
    const { basePrice, variants, extraIds } = getValues();
    const isLosing =
      (hasOwnPrice(next) ? variants.some((choice) => !isBlankChoice(choice)) : !!basePrice?.trim()) ||
      (next === "ADDON" && extraIds.length > 0);
    if (isLosing) setNextKind(next);
    else changeKind(next);
  }

  function getCategoryPlaceholder() {
    if (categories.isPending) return t("categoriesLoading");
    return t("chooseCategory");
  }

  const textProps = (name: "nameAr" | "nameEn" | "descriptionAr" | "descriptionEn" | "imageUrl" | "basePrice") => ({
    id: `${id}-${name}`,
    ...register(name),
    autoComplete: "off",
    isError: !!errors[name],
    "aria-describedby": errors[name] ? `${id}-${name}-error` : undefined,
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        // A window opened from here sends its events here too
        if (event.target === event.currentTarget) void save(false)(event);
      }}
      className="grid items-start gap-4 xl:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)] xl:grid-rows-[auto_1fr]"
    >
      {isCombo && product && (
        <ComboStopPanel
          product={product}
          currency={currency}
          onAction={onAction}
          action={action}
          isSaving={!!saving}
          isDirty={isDirty || !!photo}
        />
      )}
      <Card className="gap-5 p-4 md:p-6">
        <h2 className="text-xl leading-8 font-bold">{t("basics")}</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          {(["nameAr", "nameEn"] as const).map((name) => (
            <div key={name} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${id}-${name}`}>{t(name)}</Label>
              <Input {...textProps(name)} dir={name === "nameAr" ? "rtl" : "ltr"} aria-required={name === "nameAr"} />
              <ErrorField id={`${id}-${name}-error`} error={errors[name]} />
            </div>
          ))}
          {(["descriptionAr", "descriptionEn"] as const).map((name) => (
            <div key={name} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${id}-${name}`}>{t(name)}</Label>
              <Textarea {...textProps(name)} dir={name === "descriptionAr" ? "rtl" : "ltr"} className="max-h-60" />
              <ErrorField id={`${id}-${name}-error`} error={errors[name]} />
            </div>
          ))}
        </div>

        {!isCombo && (
          <div className="flex flex-col gap-2">
            <span id={`${id}-kind`} className="text-sm font-bold">
              {t("kind")}
            </span>
            <Controller
              control={control}
              name="kind"
              render={({ field: { ref, value, name, onBlur } }) => (
                <RadioGroup
                  name={name}
                  onBlur={onBlur}
                  value={value}
                  onValueChange={(next) => askToChangeKind(next as ProductKind)}
                  disabled={!canChangeKind}
                  aria-labelledby={`${id}-kind`}
                  aria-describedby={canChangeKind ? undefined : `${id}-kind-hint`}
                  className="flex flex-wrap"
                >
                  {kinds.map((option) => (
                    <OptionLabel key={option}>
                      <RadioGroupItem value={option} inputRef={option === value ? ref : undefined} />
                      {tKinds(option)}
                    </OptionLabel>
                  ))}
                </RadioGroup>
              )}
            />
            {!canChangeKind && (
              <p id={`${id}-kind-hint`} className="text-xs text-muted-foreground">
                {t("kindLocked")}
              </p>
            )}
          </div>
        )}

        {isCombo && (
          <Controller
            control={control}
            name="comboItems"
            render={({ field: { value, onChange } }) => (
              <ComboItems
                value={value}
                onChange={onChange}
                components={components}
                control={control}
                product={product}
                userId={userId}
                currency={currency}
              />
            )}
          />
        )}

        <div className="flex flex-col gap-3 border-t pt-5">
          {hasOwnPrice(kind) ? (
            <div className="flex max-w-xs flex-col gap-1.5">
              <Label htmlFor={`${id}-basePrice`}>
                {t(kind === "WEIGHT" ? "kiloPrice" : isCombo ? "comboPrice" : "unitPrice", { currency })}
              </Label>
              <Input
                {...textProps("basePrice")}
                inputMode="decimal"
                dir="ltr"
                className="rtl:text-right"
                aria-describedby={errors.basePrice ? `${id}-basePrice-error` : `${id}-basePrice-hint`}
              />
              <ErrorField id={`${id}-basePrice-error`} error={errors.basePrice} />
              <p id={`${id}-basePrice-hint`} className="text-xs text-muted-foreground">
                {t("priceHint")}
              </p>
            </div>
          ) : (
            <ProductOptions control={control} product={product} currency={currency} />
          )}
        </div>

        <ProductDiscount control={control} product={product} currency={currency} />

        {kind !== "ADDON" && (
          <Controller
            control={control}
            name="extraIds"
            render={({ field: { value, onChange } }) => (
              <ProductExtras value={value} onChange={onChange} product={product} userId={userId} currency={currency} />
            )}
          />
        )}
      </Card>

      <Card className="gap-4 p-4 md:p-6 xl:row-span-2">
        <h2 className="text-xl leading-8 font-bold">{t("publishing")}</h2>

        <ProductImage
          url={imageUrl}
          photo={photo}
          onPhotoChange={setPhoto}
          onRemove={() => setValue("imageUrl", "", { shouldValidate: true, shouldDirty: true })}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-imageUrl`}>{t("image")}</Label>
          <Input
            {...textProps("imageUrl")}
            dir="ltr"
            aria-describedby={errors.imageUrl ? `${id}-imageUrl-error` : `${id}-imageUrl-hint`}
          />
          <ErrorField id={`${id}-imageUrl-error`} error={errors.imageUrl} />
          <p id={`${id}-imageUrl-hint`} className="text-xs wrap-anywhere text-muted-foreground">
            {t.rich("imageHint", { path: (path) => <bdi dir="ltr">{path}</bdi> })}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-categoryId`}>{t("category")}</Label>
          <Controller
            control={control}
            name="categoryId"
            render={({ field: { ref, value, onChange, ...field } }) => (
              <Select
                {...field}
                // A combo has only one place to be
                disabled={isCombo}
                items={categoryItems}
                // Null shows the placeholder
                value={value || null}
                onValueChange={(next) => onChange(next ?? "")}
              >
                <SelectTrigger
                  ref={ref}
                  id={`${id}-categoryId`}
                  className="w-full"
                  aria-required
                  aria-invalid={!!errors.categoryId || undefined}
                  aria-describedby={errors.categoryId ? `${id}-categoryId-error` : undefined}
                >
                  <SelectValue placeholder={getCategoryPlaceholder()} />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectGroup>
                    {categoryItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}
          />
          <ErrorField id={`${id}-categoryId-error`} error={errors.categoryId} />
          {categories.isError && (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
              {t("categoriesError")}
              <Button type="button" variant="outline" size="xs" loading={categories.isFetching} onClick={() => categories.refetch()}>
                {t("retry")}
              </Button>
            </div>
          )}
          {categories.data && options.length === 0 && (
            <p role="status" className="text-xs text-muted-foreground">
              {t("noCategories")}
            </p>
          )}
          {/* In a window, so nothing typed here is lost */}
          {!isCombo && (
            <CreateCategoryDialog
              variant="outline"
              onSaved={(category) => {
                setAdded(category);
                setValue("categoryId", category.id, { shouldDirty: true, shouldValidate: true });
              }}
            />
          )}
        </div>

        {(
          [
            ["isAvailable", "availability", "available", "unavailable"],
            ["isFeatured", "featured", "yes", "no"],
          ] as const
        ).map(([name, label, on, off]) => {
          const items = [
            { value: true, label: t(on) },
            { value: false, label: t(off) },
          ];
          return (
            <div key={name} className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-${name}`}>{t(label)}</Label>
              <Controller
                control={control}
                name={name}
                render={({ field: { ref, onChange, ...field } }) => (
                  <Select {...field} items={items} onValueChange={(next) => onChange(next ?? false)}>
                    <SelectTrigger ref={ref} id={`${id}-${name}`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      <SelectGroup>
                        {items.map((item) => (
                          <SelectItem key={String(item.value)} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          );
        })}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-displayOrder`}>{t("order")}</Label>
          <Input
            id={`${id}-displayOrder`}
            {...register("displayOrder", { valueAsNumber: true })}
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            isError={!!errors.displayOrder}
            aria-describedby={errors.displayOrder ? `${id}-displayOrder-error` : `${id}-displayOrder-hint`}
          />
          <ErrorField id={`${id}-displayOrder-error`} error={errors.displayOrder} />
          <p id={`${id}-displayOrder-hint`} className="text-xs text-muted-foreground">
            {t("orderHint")}
          </p>
        </div>

        {product && (
          <ProductActions
            product={product}
            currency={currency}
            onAction={onAction}
            action={action}
            isSaving={!!saving}
            isDirty={isDirty || !!photo}
          />
        )}
      </Card>

      <ProductSave
        control={control}
        validate={validate}
        product={product}
        currency={currency}
        listHref={listHref}
        initial={initial}
        hasPhoto={!!photo}
        isCategoryActive={isCategoryActive}
        saving={saving}
        // The save says what the admin saw, so it waits for the prices of the items
        isBusy={!!saving || !!action || components.total === undefined}
        onSave={(isPublishing) => void save(isPublishing)()}
        error={error}
        onReload={onReload}
        isReloading={isReloading}
      />

      <ConfirmDialog
        isOpen={!!nextKind}
        onClose={() => setNextKind(undefined)}
        title={t("kindTitle")}
        text={t("kindText")}
        confirm={t("kindConfirm")}
        cancel={t("kindCancel")}
        onConfirm={() => nextKind && changeKind(nextKind)}
      />
    </form>
  );
}
