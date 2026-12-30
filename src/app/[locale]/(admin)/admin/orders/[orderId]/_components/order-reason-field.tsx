import { useTranslations } from "next-intl";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { maxReasonLength } from "@/features/admin-orders/_schemas/admin-order-actions.schema";
import { ErrorField } from "@/shared/components/error-field";
import type { OrderReasonFieldProps } from "../_types/order-actions.types";
import { getReasonProblem } from "../_utils/order-actions.utils";

// The box for an admin's reason, with its counter and what is wrong with it
export function OrderReasonField({ label, length, problem, ...props }: OrderReasonFieldProps) {
  const t = useTranslations("Admin.Orders.Details.Actions");
  const error = problem
    ? {
        type: problem,
        message: t(`validation.${getReasonProblem(problem)}`, { max: maxReasonLength }),
      }
    : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="action-reason">{label}</Label>
      <Textarea
        id="action-reason"
        className="max-h-40"
        isError={!!error}
        aria-describedby={error ? "action-reason-error action-reason-count" : "action-reason-count"}
        {...props}
      />
      <div className="flex items-start justify-between gap-3">
        <ErrorField id="action-reason-error" error={error} />
        <span id="action-reason-count" className="ms-auto shrink-0 text-xs text-muted-foreground">
          <span aria-hidden="true" dir="ltr">
            {length}/{maxReasonLength}
          </span>
          <span className="sr-only">{t("count", { length, max: maxReasonLength })}</span>
        </span>
      </div>
    </div>
  );
}
