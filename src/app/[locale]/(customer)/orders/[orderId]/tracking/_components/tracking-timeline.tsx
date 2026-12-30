import { Check } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { Separator } from "@/components/ui/separator";
import type { CustomerOrderDetails } from "@/shared/_types/customer-order.types";

// The way to the customer
const steps = ["PENDING", "IN_PROGRESS", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

export function TrackingTimeline({
  order,
  timeZone,
}: {
  order: CustomerOrderDetails;
  timeZone: string;
}) {
  const t = useTranslations("OrderTrackingPage");
  const format = useFormatter();
  // Pages that were left stay hidden in the document, so a fixed id could repeat
  const headingId = useId();
  const noteId = useId();
  // The saved status decides where the order is, the history can have gaps
  const current = steps.findIndex((step) => step === order.status);
  // Cancelled, rejected and failed orders are off this way. They get a grey outline,
  // which doesn't say what did or didn't happen
  const isOutline = current === -1;

  // Only real times. The first accept counts, but the latest time it went out
  function getTime(step: (typeof steps)[number]) {
    if (step === "PENDING") return order.createdAt;
    const events = order.statusHistory.filter(({ status }) => status === step);
    return events.at(step === "IN_PROGRESS" ? 0 : -1)?.createdAt;
  }

  const formatTime = (time: string) =>
    format.dateTime(new Date(time), {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    });

  return (
    <>
      <h2 id={headingId} className="text-xl leading-7.25 font-black">
        {t("timeline")}
      </h2>
      <ol
        aria-labelledby={headingId}
        aria-describedby={isOutline ? noteId : undefined}
        className="flex flex-col gap-3"
      >
        {steps.map((step, index) => {
          const isCurrent = index === current;
          const time = index <= current ? getTime(step) : undefined;
          // An earlier step is only ticked when it was recorded
          const isDone = index < current && !!time;
          const state = isCurrent
            ? "current"
            : isDone
              ? "done"
              : index < current
                ? "unrecorded"
                : "upcoming";

          return (
            <li
              key={step}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2.25 ${isCurrent ? "bg-error-surface" : "bg-background"}`}
            >
              <span
                aria-hidden="true"
                className={`flex size-6.75 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isCurrent || isDone
                    ? "bg-success-surface text-success"
                    : "bg-card text-muted-foreground"
                }`}
              >
                {isCurrent || isDone ? <Check className="size-3.75" /> : index + 1}
              </span>
              <span
                className={`min-w-0 flex-1 text-[13px] leading-4.75 ${
                  isCurrent ? "font-bold" : isDone ? "" : "text-muted-foreground"
                }`}
              >
                {t(`steps.${step}`)}
                {!isOutline && <span className="sr-only"> ({t(`stepStates.${state}`)})</span>}
              </span>
              <span className="shrink-0 text-xs font-bold text-muted-foreground">
                {time ? (
                  <time dateTime={time}>{formatTime(time)}</time>
                ) : (
                  <span aria-hidden="true">—</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>

      {isOutline && (
        <p id={noteId} className="text-xs text-muted-foreground">
          {t("outline")}
        </p>
      )}
      {order.status === "OUT_FOR_DELIVERY" && (
        <>
          <Separator />
          {order.currentDriver && (
            <div className="text-sm font-bold wrap-anywhere">
              <p>
                {t.rich("driver", {
                  name: order.currentDriver.name,
                  bdi: (chunks) => <bdi>{chunks}</bdi>,
                })}
              </p>
              {order.currentDriver.phoneNumber && (
                <p>
                  <bdi dir="ltr">{order.currentDriver.phoneNumber}</bdi>
                </p>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">{t("statusOnly")}</p>
        </>
      )}
      {order.status === "DELIVERED" && order.deliveredAt && (
        <p className="text-xs font-bold text-success">
          {t("deliveredAt", { time: formatTime(order.deliveredAt) })}
        </p>
      )}
    </>
  );
}
