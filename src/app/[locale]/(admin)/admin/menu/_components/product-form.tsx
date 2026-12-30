import { cn } from "cn";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Info, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { Link } from "@/i18n/navigation";
import {
  buildProductSchema,
  hasOwnPrice,
  type ProductData,
  type ProductInput,
  productKinds,
} from "@/shared/_schemas/admin-products.schema";
import type { AdminProduct } from "@/shared/_types/admin-products.types";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { OptionLabel } from "@/shared/components/option-label";
import { useCategories } from "../../categories/_hooks/use-categories";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductFormProps } from "../_types/products.types";
import { getProblem } from "../_utils/products.utils";
import { ProductActions } from "./product-actions";
import { ProductImage } from "./product-image";

const getValues = (product?: AdminProduct): ProductInput => ({
  nameAr: product?.nameAr ?? "",
  nameEn: product?.nameEn ?? "",
  descriptionAr: product?.descriptionAr ?? "",
  descriptionEn: product?.descriptionEn ?? "",
  imageUrl: product?.imageUrl ?? "",
  categoryId: product?.category.id ?? "",
  kind: product?.kind ?? "SANDWICH",
  basePrice: product?.basePrice ?? "",
  isAvailable: product?.isAvailable ?? false,
  isFeatured: product?.isFeatured ?? false,
  displayOrder: product?.displayOrder ?? 0,
});

// Loading the product again is the only way out of these
const reloadCodes = ["PRODUCT_CHANGED", "PRODUCT_ARCHIVED", "PRODUCT_KIND_LOCKED"];

export function ProductForm({
  product,
  userId,
  currency,
  onSave,
  isSaving,
  onAction,
  action,
  error,
  onReload,
  isReloading,
}: ProductFormProps) {
  const t = useTranslations("Admin.Products.Form");
  const tKinds = useTranslations("Admin.Products.kinds");
  const tProblems = useTranslations("Admin.Products.Problems");
  const { getName, formatPrice } = useProductFormat(currency);
  const id = useId();
  const categories = useCategories(userId);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProductInput, unknown, ProductData>({
    resolver: zodResolver(
      buildProductSchema(
        {
          nameArRequired: t("nameArRequired"),
          categoryRequired: t("categoryRequired"),
          tooLong: (max) => t("tooLong", { max }),
          invalidText: t("invalidText"),
          invalidImage: t("invalidImage"),
          invalidPrice: t("invalidPrice"),
          invalidOrder: t("invalidOrder"),
        },
        product?.imageUrl,
        product?.basePrice,
      ),
    ),
    defaultValues: getValues(product),
  });

  // After a save or a reload, the form shows what the server has now
  useEffect(() => reset(getValues(product)), [product, reset]);

  const [kind, imageUrl] = useWatch({ control, name: ["kind", "imageUrl"] });
  const canChangeKind = product?.canChangeKind ?? true;
  const kinds = productKinds.filter((value) => value !== "OTHER" || product?.kind === "OTHER");

  // The product can stay in a category that was turned off, but nothing new goes there
  const active = categories.data?.data.filter(({ isActive }) => isActive) ?? [];
  const current = product?.category;
  const options = !current || active.some((category) => category.id === current.id) ? active : [current, ...active];
  const categoryItems = options.map((category) => ({
    value: category.id,
    label: category.isActive ? getName(category) : t("categoryOff", { name: getName(category) }),
  }));

  function getCategoryPlaceholder() {
    if (categories.isPending) return t("categoriesLoading");
    return t("chooseCategory");
  }

  const problem = error && getProblem(error);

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
      onSubmit={handleSubmit(onSave)}
      className="grid items-start gap-4 xl:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)]"
    >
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

        <div className="flex flex-col gap-2">
          <span id={`${id}-kind`} className="text-sm font-bold">
            {t("kind")}
          </span>
          <Controller
            control={control}
            name="kind"
            render={({ field: { ref, value, onChange, ...field } }) => (
              <RadioGroup
                {...field}
                value={value}
                onValueChange={(next) => {
                  onChange(next);
                  // Its field goes away, and a wrong price in it would block saving
                  if (!hasOwnPrice(next)) setValue("basePrice", "", { shouldValidate: true });
                }}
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

        <div className="flex flex-col gap-3 border-t pt-5">
          {hasOwnPrice(kind) ? (
            <div className="flex max-w-xs flex-col gap-1.5">
              <Label htmlFor={`${id}-basePrice`}>
                {t(kind === "WEIGHT" ? "kiloPrice" : "unitPrice", { currency })}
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
            <>
              <h3 className="font-bold">{t("options")}</h3>
              {product && product.variants.length > 0 ? (
                <>
                  <ul className="divide-y rounded-lg border">
                    {product.variants.map((variant) => (
                      <li key={variant.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-2.5 text-sm">
                        <span className="font-bold wrap-anywhere">{getName(variant)}</span>
                        <span className="text-muted-foreground">
                          {variant.price ? formatPrice(Number(variant.price)) : t("unknownPrice")}
                          {!variant.isAvailable && ` · ${t("optionOff")}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted-foreground">{t("optionsKept")}</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{t("optionsHint")}</p>
              )}
            </>
          )}
        </div>

        <Alert variant={product?.status === "PUBLISHED" ? "info" : "warning"} role="note">
          {product?.status === "PUBLISHED" ? <Info aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
          <AlertTitle>{t(product?.status === "PUBLISHED" ? "publishedTitle" : "draftTitle")}</AlertTitle>
          <AlertDescription>
            {t(product?.status === "PUBLISHED" ? "publishedText" : "draftText")}
          </AlertDescription>
        </Alert>

        <ErrorBox error={problem && tProblems(problem)} />
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            loading={isSaving}
            disabled={isSaving || !!action}
            // Keeps the keyboard focus here, to try again if saving fails
            focusableWhenDisabled
            className="h-auto min-h-11 max-w-full py-2 whitespace-normal"
          >
            {!isSaving && <Check aria-hidden="true" />}
            {t(product?.status === "PUBLISHED" ? "save" : "saveDraft")}
          </Button>
          {problem && reloadCodes.includes(problem) && (
            <Button type="button" variant="outline" loading={isReloading} focusableWhenDisabled onClick={onReload}>
              {tProblems("reload")}
            </Button>
          )}
        </div>
      </Card>

      <Card className="gap-4 p-4 md:p-6">
        <h2 className="text-xl leading-8 font-bold">{t("publishing")}</h2>

        <ProductImage url={imageUrl} />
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
          {categories.data && active.length === 0 && (
            <div role="status" className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {t("noCategories")}
              <Link href="/admin/categories" className={cn(buttonVariants({ variant: "outline", size: "xs" }))}>
                {t("manageCategories")}
              </Link>
            </div>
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
            min={0}
            step={1}
            inputMode="numeric"
            isError={!!errors.displayOrder}
            aria-describedby={errors.displayOrder ? `${id}-displayOrder-error` : undefined}
          />
          <ErrorField id={`${id}-displayOrder-error`} error={errors.displayOrder} />
        </div>

        {product && (
          <ProductActions
            product={product}
            currency={currency}
            onAction={onAction}
            action={action}
            isSaving={isSaving}
            isDirty={isDirty}
          />
        )}
      </Card>
    </form>
  );
}
