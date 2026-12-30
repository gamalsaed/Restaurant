import { Check, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/shared/components/error-box";
import { ltr } from "../orders/[orderId]/_components/order-details-header";
import type { AcceptOrderDialogProps } from "../_types/operations-board.types";

// The order's page accepts with one click. A drop is easier to do by mistake, so it asks first
export function AcceptOrderDialog({
  order,
  onConfirm,
  isPending,
  error,
  isOutdated,
  onRefresh,
  isRefreshing,
}: AcceptOrderDialogProps) {
  const t = useTranslations("Admin.Orders.Details.Actions");
  const tBoard = useTranslations("Admin.Board.actions");

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div>
        <AlertDialogTitle className="text-xl leading-8 md:text-[22px]">
          {tBoard("acceptTitle")}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {t.rich("orderNumber", { number: String(order.number), ltr })}
          {" · "}
          <bdi>{order.customer.name}</bdi>
        </AlertDialogDescription>
      </div>

      <Alert variant="info" role="note">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>{tBoard("acceptNote")}</AlertTitle>
      </Alert>

      <ErrorBox error={error} />

      <div className="flex flex-wrap gap-3">
        {isOutdated && !isPending ? (
          <Button loading={isRefreshing} focusableWhenDisabled onClick={onRefresh}>
            {t("check")}
          </Button>
        ) : (
          <Button loading={isPending} focusableWhenDisabled onClick={onConfirm}>
            {!isPending && <Check aria-hidden="true" />}
            {t("accept")}
          </Button>
        )}
        <AlertDialogCancel disabled={isPending}>{t("back")}</AlertDialogCancel>
      </div>
    </div>
  );
}
