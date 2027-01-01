import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CouponType } from "@/generated/prisma/enums";
import { createCouponSchema } from "@/shared/_schemas/admin-coupons.schema";
import type { AdminCoupon } from "@/shared/_types/admin-coupons.types";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { OptionLabel } from "@/shared/components/option-label";
import type { CouponSave } from "../_hooks/use-coupons";
import {
  buildCouponFormSchema,
  type CouponFormValues,
  getCouponFormValues,
  toCouponData,
} from "../_utils/coupon-form.utils";
import { CouponDayField } from "./coupon-day-field";

type CouponFormProps = {
  today: string;
  opened?: AdminCoupon;
  isSaving: boolean;
  // Already translated
  error: string | null;
  onSave: (save: CouponSave) => void;
  onCancel: () => void;
};

export function CouponForm({ today, opened, isSaving, error, onSave, onCancel }: CouponFormProps) {
  const t = useTranslations("Admin.Coupons");
  const id = useId();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<CouponFormValues>({
    resolver: zodResolver(buildCouponFormSchema((field) => t(`validation.${field}`))),
    defaultValues: getCouponFormValues(today, opened),
  });
  const [type, startsOn] = useWatch({ control, name: ["type", "startsOn"] });

  function save(values: CouponFormValues) {
    const { code, ...terms } = createCouponSchema.parse(toCouponData(values));
    onSave(opened ? { opened, data: terms } : { data: { code, ...terms } });
  }

  const renderInput = (name: Exclude<keyof CouponFormValues, "type" | "startsOn" | "endsOn">, label: string) => (
    <div key={name} className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={`${id}-${name}`}>{label}</Label>
      <Input
        id={`${id}-${name}`}
        {...register(name)}
        dir="ltr"
        className="rtl:text-right"
        inputMode={name === "code" ? undefined : "numeric"}
        autoComplete="off"
        autoCapitalize={name === "code" ? "characters" : undefined}
        spellCheck={false}
        readOnly={isSaving}
        isError={!!errors[name]}
        aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}
      />
      <ErrorField id={`${id}-${name}-error`} error={errors[name]} />
    </div>
  );

  const renderDay = (name: "startsOn" | "endsOn") => (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, value, onChange } }) => (
        <CouponDayField
          id={`${id}-${name}`}
          ref={ref}
          label={t(name)}
          value={value}
          today={today}
          min={name === "endsOn" ? startsOn : undefined}
          disabled={isSaving}
          error={errors[name]}
          onChange={onChange}
        />
      )}
    />
  );

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit(save)}>
      {/* Orders and customers already have the code, so it stays */}
      {!opened && renderInput("code", t("code"))}

      <div className="flex flex-col gap-1.5">
        <span id={`${id}-type`} className="text-sm font-bold">
          {t("type")}
        </span>
        <Controller
          control={control}
          name="type"
          render={({ field: { value, onChange } }) => (
            <RadioGroup
              aria-labelledby={`${id}-type`}
              value={value}
              onValueChange={onChange}
              disabled={isSaving}
              className="sm:grid-cols-2"
            >
              {Object.values(CouponType).map((option) => (
                <OptionLabel key={option}>
                  <RadioGroupItem value={option} />
                  {t(`types.${option}`)}
                </OptionLabel>
              ))}
            </RadioGroup>
          )}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {renderInput("value", t(type === "PERCENT" ? "percent" : "amount"))}
        {type === "PERCENT" && renderInput("maxDiscount", t("maxDiscount"))}
        {renderInput("minimumOrder", t("minimumOrder"))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {renderDay("startsOn")}
        {renderDay("endsOn")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {renderInput("maxUses", t("maxUses"))}
        {renderInput("maxUsesPerCustomer", t("maxUsesPerCustomer"))}
      </div>

      <p className="text-xs leading-5 text-muted-foreground">{t(opened ? "editNote" : "optionalNote")}</p>
      <ErrorBox error={error} />

      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSaving} onClick={onCancel}>
          {t("cancel")}
        </Button>
        {/* Keeps the keyboard focus here while it saves */}
        <Button type="submit" loading={isSaving} disabled={!isDirty} focusableWhenDisabled={isSaving}>
          {t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
