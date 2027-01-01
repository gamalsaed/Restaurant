import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { DeliveryFailureReason } from "@/generated/prisma/enums";
import { maxReasonLength } from "@/features/admin-orders/_schemas/admin-order-actions.schema";
import type { ActiveDelivery } from "@/shared/_types/driver-orders.types";
import { ErrorBox } from "@/shared/components/error-box";
import { InfoNote } from "../../../../_components/info-note";
import { useDeliveryOutcome } from "../_hooks/use-delivery-outcome";

const reasons: DeliveryFailureReason[] = [
  "CUSTOMER_REFUSED",
  "NO_ANSWER",
  "PHONE_OFF",
  "WRONG_ADDRESS",
  "CUSTOMER_ABSENT",
  "OTHER",
];

type FailureDialogProps = { order: ActiveDelivery; userId: string };

export function FailureDialog({ order, userId }: FailureDialogProps) {
  const t = useTranslations("Driver.fail");
  const [open, setOpen] = useState(false);
  const outcome = useDeliveryOutcome(userId, order.attemptId);

  function changeOpen(isOpen: boolean) {
    // It is being saved, so there is nothing to go back to yet
    if (outcome.isPending) return;
    outcome.reset();
    setOpen(isOpen);
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger
        render={
          <Button
            variant="outline"
            size="lg"
            className="flex-1 border-transparent bg-error-surface text-primary"
          />
        }
      >
        <TriangleAlert aria-hidden="true" />
        {t("button")}
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] overflow-y-auto data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-md">
        {/* It goes away with the dialog, and what was chosen with it */}
        <FailureSteps orderNumber={order.orderNumber} outcome={outcome} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

type FailureStepsProps = {
  orderNumber: number;
  outcome: ReturnType<typeof useDeliveryOutcome>;
};

function FailureSteps({ orderNumber, outcome }: FailureStepsProps) {
  const t = useTranslations("Driver.fail");
  const tReason = useTranslations("Driver.failureReasons");
  const tOutcome = useTranslations("Driver.outcome");
  const [step, setStep] = useState<"reason" | "explain" | "confirm">("reason");
  const [reason, setReason] = useState<DeliveryFailureReason | null>(null);
  const [note, setNote] = useState("");
  const { mutate, reset, isPending, error } = outcome;

  // The button that was pressed is gone, so the focus moves to the new step
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [step]);

  function changeReason() {
    reset();
    setStep("reason");
  }

  const noteField = (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="failure-note">{t(reason === "OTHER" ? "noteRequired" : "noteOptional")}</Label>
      <Textarea
        id="failure-note"
        className="max-h-40 min-h-24"
        value={note}
        maxLength={maxReasonLength}
        aria-required={reason === "OTHER"}
        aria-describedby="failure-note-hint"
        // Not disabled, that would throw the focus out of the dialog
        readOnly={isPending}
        onChange={(event) => setNote(event.target.value)}
      />
    </div>
  );

  const heading = (
    <div>
      <p className="text-xs font-bold text-primary">
        {t("step", { step: step === "confirm" ? 2 : 1 })} · <bdi>#B-{orderNumber}</bdi>
      </p>
      <AlertDialogTitle ref={title} tabIndex={-1} className="text-xl leading-8 outline-none">
        {t(`${step}.title`)}
      </AlertDialogTitle>
      <AlertDialogDescription>{t(`${step}.description`)}</AlertDialogDescription>
    </div>
  );

  if (step === "reason") {
    return (
      <>
        {heading}
        <RadioGroup
          aria-label={t("reason.title")}
          value={reason}
          onValueChange={(value) => setReason(value as DeliveryFailureReason)}
        >
          {reasons.map((value) => (
            <Label
              key={value}
              className="min-h-12 cursor-pointer rounded-lg border px-3.5 py-2 text-sm has-data-checked:border-primary has-data-checked:bg-error-surface"
            >
              <RadioGroupItem value={value} />
              {tReason(value)}
            </Label>
          ))}
        </RadioGroup>
        <InfoNote title={t("reason.noteTitle")}>{t("reason.note")}</InfoNote>
        <div className="flex flex-col gap-2.5">
          <Button
            disabled={!reason}
            onClick={() => setStep(reason === "OTHER" ? "explain" : "confirm")}
          >
            {t(reason ? "reason.next" : "reason.choose")}
          </Button>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
        </div>
      </>
    );
  }

  if (step === "explain") {
    return (
      <>
        {heading}
        {noteField}
        <div id="failure-note-hint">
          <InfoNote title={t("privacyTitle")}>{t("privacy")}</InfoNote>
        </div>
        <div className="flex flex-col gap-2.5">
          <Button disabled={!note.trim()} onClick={() => setStep("confirm")}>
            {t(note.trim() ? "explain.next" : "explain.write")}
          </Button>
          <Button variant="outline" onClick={changeReason}>
            {t("changeReason")}
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      {heading}
      <dl className="flex flex-col gap-2.5 rounded-lg border p-3.5 text-sm wrap-anywhere">
        <div>
          <dt className="text-xs text-muted-foreground">{t("confirm.reason")}</dt>
          <dd className="font-bold text-primary">{reason && tReason(reason)}</dd>
        </div>
        {reason === "OTHER" && (
          <div>
            <dt className="text-xs text-muted-foreground">{t("confirm.note")}</dt>
            <dd dir="auto">{note.trim()}</dd>
          </div>
        )}
      </dl>
      {reason !== "OTHER" && (
        <>
          {noteField}
          <p id="failure-note-hint" className="-mt-2 text-xs text-muted-foreground">
            {t("privacy")}
          </p>
        </>
      )}
      <Alert variant="warning" role="note">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>{t("confirm.warningTitle")}</AlertTitle>
        <AlertDescription>{t("confirm.warning")}</AlertDescription>
      </Alert>
      <ErrorBox error={error && error.cause !== 409 ? tOutcome("failed") : null} />
      <div className="flex flex-col gap-2.5">
        <Button
          loading={isPending}
          focusableWhenDisabled
          onClick={() => reason && mutate({ reason, note: note.trim() || undefined })}
        >
          {t("confirm.submit")}
        </Button>
        <Button variant="outline" disabled={isPending} onClick={changeReason}>
          {t("changeReason")}
        </Button>
      </div>
    </>
  );
}
