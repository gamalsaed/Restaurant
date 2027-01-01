import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ActiveDelivery } from "@/shared/_types/driver-orders.types";
import { ErrorBox } from "@/shared/components/error-box";
import { InfoNote } from "../../../../_components/info-note";
import { useDeliveryOutcome } from "../_hooks/use-delivery-outcome";

type DeliverDialogProps = { order: ActiveDelivery; userId: string; amount: string };

export function DeliverDialog({ order, userId, amount }: DeliverDialogProps) {
  const t = useTranslations("Driver.deliver");
  const tOutcome = useTranslations("Driver.outcome");
  const [open, setOpen] = useState(false);
  const { mutate, reset, isPending, error } = useDeliveryOutcome(userId, order.attemptId);

  function changeOpen(isOpen: boolean) {
    // It is being saved, so there is nothing to go back to yet
    if (isPending) return;
    reset();
    setOpen(isOpen);
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger render={<Button size="lg" className="flex-1" />}>
        <Check aria-hidden="true" />
        {t("button")}
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] overflow-y-auto data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-md">
        <AlertDialogMedia className="mb-0 size-13 rounded-xl bg-success-surface text-success">
          <Check aria-hidden="true" />
        </AlertDialogMedia>
        <div>
          <AlertDialogTitle className="text-xl leading-8">{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </div>
        <dl className="rounded-lg border p-3.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("order")}</dt>
            <dd className="font-bold">
              <bdi>#B-{order.orderNumber}</bdi>
            </dd>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{t("amount")}</dt>
            <dd className="text-xl font-bold text-primary">{amount}</dd>
          </div>
        </dl>
        <InfoNote title={t("noteTitle")}>{t("note")}</InfoNote>
        <ErrorBox error={error && error.cause !== 409 ? tOutcome("failed") : null} />
        <div className="flex flex-col gap-2.5">
          <Button loading={isPending} focusableWhenDisabled onClick={() => mutate(null)}>
            {t("confirm")}
          </Button>
          <AlertDialogCancel disabled={isPending}>{t("back")}</AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
