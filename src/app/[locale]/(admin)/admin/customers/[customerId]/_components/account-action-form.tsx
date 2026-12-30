import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { AlertDialogCancel, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  maxSuspensionReasonLength,
  suspensionFormSchema,
} from "@/features/admin-customers/_schemas/admin-customers.schema";
import {
  canChangeAccount,
  getCustomerCode,
  getExpectedAccount,
} from "@/features/admin-customers/_utils/customer.utils";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import type { AccountActionFormProps } from "../_types/customer-details.types";

// The inside of the dialog. It goes away when the dialog closes, and what was typed with it
export function AccountActionForm({
  namespace = "Admin.Customers.Details.Actions",
  getCode = getCustomerCode,
  action,
  reviewed,
  error,
  isPending,
  isStale,
  needsCheck,
  isReloading,
  onConfirm,
  onReload,
}: AccountActionFormProps) {
  const t = useTranslations(namespace);
  const tStatus = useTranslations("Admin.Customers.Status");
  const id = useId();
  const [isConfirmed, setConfirmed] = useState(false);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm({
    resolver: action === "suspend" ? zodResolver(suspensionFormSchema) : undefined,
    defaultValues: { reason: "" },
  });
  const length = useWatch({ control, name: "reason" }).trim().length;

  const problem = errors.reason?.type;
  const reasonError = errors.reason && {
    ...errors.reason,
    message: t(
      `suspend.validation.${problem === "too_small" ? "required" : problem === "too_big" ? "tooLong" : "invalid"}`,
      { max: maxSuspensionReasonLength },
    ),
  };
  const isDanger = action === "suspend" || action === "archive";
  const isAllowed = canChangeAccount(action, reviewed);

  return (
    <form
      noValidate
      className="flex min-w-0 flex-col gap-5"
      onSubmit={handleSubmit(({ reason }) => {
        if (action === "archive" && !isConfirmed) return;
        const expected = getExpectedAccount(reviewed);
        onConfirm(action === "suspend" ? { action, reason, expected } : { action, expected });
      })}
    >
      <div className="flex flex-col gap-1.5">
        <AlertDialogTitle className="text-xl leading-8 md:text-[22px]">
          {t(`${action}.title`)}
        </AlertDialogTitle>
        <AlertDialogDescription>{t(`${action}.description`)}</AlertDialogDescription>
      </div>

      <dl className="flex flex-col gap-1 rounded-lg bg-cream px-3.5 py-3 text-sm wrap-anywhere">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{t("customer")}</dt>
          <dd className="font-bold">
            <bdi>{reviewed.name}</bdi>
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{t("code")}</dt>
          <dd dir="ltr" className="font-bold">
            {getCode(reviewed.number)}
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{t("status")}</dt>
          <dd className="font-bold">{tStatus(reviewed.accountStatus)}</dd>
        </div>
      </dl>

      {action === "restore" && isAllowed && !isStale && (
        <p className="text-sm font-bold">
          {t("restore.expected", {
            status: tStatus(reviewed.suspension ? "SUSPENDED" : "ACTIVE"),
          })}
        </p>
      )}

      {action === "suspend" && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-reason`}>{t("suspend.reason")}</Label>
          <Textarea
            id={`${id}-reason`}
            {...register("reason")}
            className="max-h-40"
            placeholder={t("suspend.placeholder")}
            // Not disabled, that would throw the focus out of the dialog
            readOnly={isPending}
            aria-required
            isError={!!reasonError}
            aria-describedby={
              reasonError ? `${id}-reason-error ${id}-reason-count` : `${id}-reason-count`
            }
          />
          <div className="flex items-start justify-between gap-3">
            <ErrorField id={`${id}-reason-error`} error={reasonError} />
            <span id={`${id}-reason-count`} className="ms-auto shrink-0 text-xs text-muted-foreground">
              <span aria-hidden="true" dir="ltr">
                {length}/{maxSuspensionReasonLength}
              </span>
              <span className="sr-only">
                {t("suspend.count", { length, max: maxSuspensionReasonLength })}
              </span>
            </span>
          </div>
        </div>
      )}

      {action === "archive" && (
        <Label className="flex items-start gap-3 leading-6">
          <Checkbox
            className="mt-1"
            checked={isConfirmed}
            onCheckedChange={setConfirmed}
            readOnly={isPending}
          />
          {t("archive.confirmation")}
        </Label>
      )}

      <ErrorBox error={error} />

      <div className="flex flex-wrap gap-3">
        {needsCheck || isStale ? (
          <Button type="button" loading={isReloading} focusableWhenDisabled onClick={onReload}>
            {t(needsCheck ? "check" : "review")}
          </Button>
        ) : (
          isAllowed && (
            <Button
              type="submit"
              variant={isDanger ? "outline" : "default"}
              className={isDanger ? "border-destructive text-destructive" : undefined}
              loading={isPending}
              disabled={action === "archive" && !isConfirmed}
              focusableWhenDisabled
            >
              {t(`${action}.confirm`)}
            </Button>
          )
        )}
        <AlertDialogCancel disabled={isPending}>{t("cancel")}</AlertDialogCancel>
      </div>
    </form>
  );
}
