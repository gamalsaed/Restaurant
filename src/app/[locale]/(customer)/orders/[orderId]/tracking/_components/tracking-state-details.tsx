import { useFormatter, useTranslations } from "next-intl";
import type { CustomerOrderStateDetails } from "@/shared/_types/customer-order.types";

// The reason and the times of rejected, cancelled, failed and reassigned orders
export function TrackingStateDetails({
  details,
  timeZone,
}: {
  details: CustomerOrderStateDetails;
  timeZone: string;
}) {
  const t = useTranslations("OrderTrackingPage");
  const format = useFormatter();

  // These can be read days later, so the day is there too. Nothing without a saved time
  const time = (key: CustomerOrderStateDetails["state"], at: string | null) =>
    at && (
      <p className="text-xs font-bold text-muted-foreground">
        <time dateTime={at}>
          {t(`times.${key}`, {
            time: format.dateTime(new Date(at), {
              day: "numeric",
              month: "long",
              hour: "numeric",
              minute: "2-digit",
              timeZone,
            }),
          })}
        </time>
      </p>
    );

  const sentence = "text-[15px] leading-5.5 text-muted-foreground wrap-anywhere";

  // The restaurant's own words for a rejection or cancellation, or our label for a failure
  const reason =
    "reason" in details
      ? details.reason
      : "failureReason" in details && details.failureReason
        ? t(`failureReasons.${details.failureReason}`)
        : null;

  return (
    <div className="flex flex-col gap-1.5">
      {details.state === "REASSIGNED" && <p className={sentence}>{t("reassigned")}</p>}
      {reason && (
        <p className={sentence}>
          {/* It can be in the other language, so it finds its own direction */}
          {t.rich("reason", { reason, bdi: (chunks) => <bdi>{chunks}</bdi> })}
        </p>
      )}
      {time(details.state === "FAILURE_CLOSED" ? "FAILED_DELIVERY" : details.state, details.at)}
      {details.state === "FAILURE_CLOSED" && (
        <>
          <p className={sentence}>{t("closed")}</p>
          {time("FAILURE_CLOSED", details.closedAt)}
        </>
      )}
    </div>
  );
}
