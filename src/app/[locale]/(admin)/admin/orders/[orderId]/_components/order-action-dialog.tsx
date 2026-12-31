import { zodResolver } from "@hookform/resolvers/zod";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { orderReasonSchema } from "@/features/admin-orders/_schemas/admin-order-actions.schema";
import { ErrorBox } from "@/shared/components/error-box";
import type { OrderActionFormProps } from "../_types/order-actions.types";
import { ltr } from "./order-details-header";
import { OrderReasonField } from "./order-reason-field";

// The inside of the dialog for reject, cancel and close failure. It goes away with the dialog,
// and the typed reason with it
export function OrderActionDialog({
  action,
  order,
  onConfirm,
  isPending,
  error,
  isOutdated,
  onRefresh,
  isRefreshing,
}: OrderActionFormProps) {
  const t = useTranslations("Admin.Orders.Details.Actions");
  const tFailure = useTranslations("Admin.Orders.Details.failureReasons");
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm({ resolver: zodResolver(orderReasonSchema), defaultValues: { reason: "" } });
  const length = useWatch({ control, name: "reason" }).trim().length;

  const failure = action === "close-failure" ? order.deliveryAttempts.at(-1) : undefined;

  return (
    <form
      noValidate
      className="flex min-w-0 flex-col gap-5"
      onSubmit={handleSubmit(({ reason }) => onConfirm(reason))}
    >
      <div>
        <AlertDialogTitle className="text-xl leading-8 md:text-[22px]">
          {t(`dialogs.${action}.title`)}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {t.rich("orderNumber", { number: String(order.number), ltr })}
        </AlertDialogDescription>
      </div>

      <Alert variant="warning" role="note">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>{t(`dialogs.${action}.warning`)}</AlertTitle>
        <AlertDescription>{t("logged")}</AlertDescription>
      </Alert>

      {failure?.failureReason && (
        <dl className="text-[13px] wrap-anywhere">
          <dt className="font-bold">{t("originalFailure")}</dt>
          <dd className="text-muted-foreground">
            {tFailure(failure.failureReason)}
            {failure.failureNote && <span className="block">{failure.failureNote}</span>}
          </dd>
        </dl>
      )}

      <OrderReasonField
        label={t("reason")}
        length={length}
        problem={errors.reason?.type}
        {...register("reason")}
        placeholder={t(`dialogs.${action}.placeholder`)}
        // Not disabled, that would throw the focus out of the dialog
        readOnly={isPending}
        aria-required
      />

      <ErrorBox error={error} />

      <div className="flex flex-wrap gap-3">
        {isOutdated && !isPending ? (
          <Button type="button" loading={isRefreshing} focusableWhenDisabled onClick={onRefresh}>
            {t("check")}
          </Button>
        ) : (
          <Button
            type="submit"
            variant="outline"
            className="border-destructive text-destructive"
            loading={isPending}
            focusableWhenDisabled
          >
            {t(`dialogs.${action}.confirm`)}
          </Button>
        )}
        <AlertDialogCancel disabled={isPending}>{t("back")}</AlertDialogCancel>
      </div>
    </form>
  );
}
