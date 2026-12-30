import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Info, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { buildProductSchema, type ProductData, type ProductInput } from "@/shared/_schemas/admin-products.schema";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { OptionLabel } from "@/shared/components/option-label";
import { useCategories } from "../../categories/_hooks/use-categories";
import { useProductFormat } from "../_hooks/use-product-format";
import { useLinkExtraToAll, useProduct, useSaveProduct } from "../_hooks/use-products";
import type { ExtraDialogProps, ExtraFormProps } from "../_types/products.types";
import { getFormValues, getProblem } from "../_utils/products.utils";

// Past the end means last, so a new sauce doesn't open its category
const lastPlace = 100_000;

// Adds an add-on, or changes the name and price of one. It's saved right away, apart from the product's form
export function ProductExtraDialog({ extraId, exampleId, productId, userId, currency, onPick, onClose }: ExtraDialogProps) {
  const t = useTranslations("Admin.Products.Extras");
  const isSavingRef = useRef(false);
  // A new one starts in the same category as the others
  const opened = useProduct(userId, extraId ?? exampleId);
  const product = opened.data?.data;
  const isFailed = opened.isError && !!extraId;
  const extra = extraId ? product : undefined;
  const { mutateAsync, isPending, error, reset } = useSaveProduct(userId, extra);
  const linkAll = useLinkExtraToAll(userId);
  const isSaving = isPending || linkAll.isPending;

  const save: ExtraFormProps["onSave"] = async (data, { isChanged, toAll }) => {
    // Two quick clicks can both arrive before the button is disabled
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    try {
      const saved = extra && !isChanged ? extra : (await mutateAsync({ data, isPublishing: !extra })).data;
      if (!extra) onPick(saved.id);
      if (toAll) {
        // The add-on itself is saved by now, so a failure here has its own message
        const linked = await linkAll.mutateAsync({ extraId: saved.id, exceptId: productId }).catch(() => undefined);
        if (linked) {
          onPick(saved.id);
          toast.success(t("linkedAll", { count: linked.data.linked }));
        } else {
          toast.error(t("linkFailed"));
        }
      } else {
        toast.success(t(extra ? "saved" : "added"));
      }
      onClose();
    } catch {
      // The message is under the fields
    } finally {
      isSavingRef.current = false;
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // Closing now would look like a cancel, but it may still be saved
        if (!open && !isSaving) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 gap-5 overflow-y-auto p-5 motion-reduce:animate-none sm:max-w-md sm:p-6"
      >
        <DialogHeader className="gap-1 pe-10">
          <DialogTitle className="text-xl leading-8">{t(extraId ? "editTitle" : "addTitle")}</DialogTitle>
          <DialogDescription>{t("dialogText")}</DialogDescription>
        </DialogHeader>
        {opened.isLoading && <Skeleton className="h-60 rounded-lg" />}
        {isFailed && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
            {t("openError")}
            <Button type="button" variant="outline" loading={opened.isFetching} onClick={() => opened.refetch()}>
              {t("retry")}
            </Button>
          </div>
        )}
        {!opened.isLoading && !isFailed && (
          <ExtraForm
            userId={userId}
            currency={currency}
            // A newer copy starts with its own values
            key={product?.updatedAt}
            extra={extra}
            categoryId={product?.category.id}
            onSave={save}
            isSaving={isSaving}
            error={error}
            onReload={() => {
              reset();
              void opened.refetch();
            }}
          />
        )}
        <DialogClose render={<Button variant="ghost" size="icon" className="absolute end-4 top-4" />}>
          <X aria-hidden="true" />
          <span className="sr-only">{t("close")}</span>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

function ExtraForm({ extra, categoryId, userId, currency, onSave, isSaving, error, onReload }: ExtraFormProps) {
  const t = useTranslations("Admin.Products.Extras");
  const tForm = useTranslations("Admin.Products.Form");
  const tProblems = useTranslations("Admin.Products.Problems");
  const { getName } = useProductFormat(currency);
  const id = useId();
  const [toAll, setToAll] = useState(false);
  const categories = useCategories(userId);
  const items = (categories.data?.data ?? [])
    .filter(({ isActive }) => isActive)
    .map((category) => ({ value: category.id, label: getName(category) }));

  const schema = buildProductSchema(
    {
      nameArRequired: tForm("nameArRequired"),
      categoryRequired: tForm("categoryRequired"),
      tooLong: (max) => tForm("tooLong", { max }),
      invalidText: tForm("invalidText"),
      invalidPrice: tForm("invalidPrice"),
    },
    extra?.imageUrl,
    extra?.basePrice,
  ).refine(({ basePrice }) => basePrice, { path: ["basePrice"], message: tForm("invalidPrice") });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ProductInput, unknown, ProductData>({
    resolver: zodResolver(schema),
    defaultValues: extra
      ? getFormValues(extra)
      : { ...getFormValues(), kind: "ADDON", isAvailable: true, categoryId: categoryId ?? "", displayOrder: lastPlace },
  });

  const problem = error && getProblem(error);

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit((data) => onSave(data, { isChanged: isDirty, toAll }))}>
      {(["nameAr", "nameEn", "basePrice"] as const).map((name) => (
        <div key={name} className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-${name}`}>{name === "basePrice" ? tForm("unitPrice", { currency }) : tForm(name)}</Label>
          <Input
            id={`${id}-${name}`}
            {...register(name)}
            dir={name === "nameAr" ? "rtl" : "ltr"}
            inputMode={name === "basePrice" ? "decimal" : undefined}
            className={name === "basePrice" ? "rtl:text-right" : undefined}
            autoComplete="off"
            aria-required={name !== "nameEn"}
            isError={!!errors[name]}
            aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}
          />
          <ErrorField id={`${id}-${name}-error`} error={errors[name]} />
        </div>
      ))}

      {!extra && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-categoryId`}>{t("category")}</Label>
          <p className="text-xs text-muted-foreground">{t("categoryHint")}</p>
          <Controller
            control={control}
            name="categoryId"
            render={({ field: { ref, value, onChange, ...field } }) => (
              <Select
                {...field}
                items={items}
                // The usual category may be off now. Null shows the placeholder
                value={items.some((item) => item.value === value) ? value : null}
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
                  <SelectValue placeholder={tForm(categories.isPending ? "categoriesLoading" : "chooseCategory")} />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectGroup>
                    {items.map((item) => (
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
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <OptionLabel>
          <Checkbox checked={toAll} onCheckedChange={setToAll} aria-describedby={`${id}-toAll`} />
          {t("toAll")}
        </OptionLabel>
        <p id={`${id}-toAll`} className="text-xs text-muted-foreground">
          {t("toAllHint")}
        </p>
      </div>

      <Alert variant="info" role="note">
        <Info aria-hidden="true" />
        <AlertTitle>{extra ? t("editNote", { count: extra.extraForCount }) : t("addNote")}</AlertTitle>
      </Alert>
      <ErrorBox error={problem && tProblems(problem)} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={isSaving} disabled={isSaving || (!!extra && !isDirty && !toAll)} focusableWhenDisabled={isSaving}>
          {!isSaving && <Check aria-hidden="true" />}
          {t(extra ? "save" : "saveNew")}
        </Button>
        {problem === "PRODUCT_CHANGED" && (
          <Button type="button" variant="outline" onClick={onReload}>
            {tProblems("reload")}
          </Button>
        )}
      </div>
    </form>
  );
}
