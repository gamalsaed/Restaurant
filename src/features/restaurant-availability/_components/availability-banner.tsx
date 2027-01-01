"use client";

import { Clock, TriangleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { clockToDate } from "@/shared/_utils/clock.utils";
import { useRestaurantAvailability } from "../_hooks/use-restaurant-availability";
import { RetryButton } from "./ordering-notice";

export function AvailabilityBanner() {
  const t = useTranslations("RestaurantAvailability.banner");
  const format = useFormatter();
  const { status, openingTime, closingTime } = useRestaurantAvailability();

  const toClock = (time: string) =>
    format.dateTime(clockToDate(time), { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  const Icon = status === "closed" ? Clock : TriangleAlert;

  return (
    // Always on the page, so screen readers hear it when it fills, and not on every check
    <div role="status">
      {status !== "open" && status !== "loading" && (
        <div className="flex items-start gap-3 border-b bg-warning-surface px-4 py-3 text-warning md:px-7.5 xl:px-14.5">
          <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="flex min-w-0 flex-col items-start text-[13px] leading-5">
            <p className="text-sm font-bold">{t(`${status}.title`)}</p>
            <p>{t(`${status}.description`)}</p>
            {status === "closed" && openingTime && closingTime && (
              <p>{t("hours", { opening: toClock(openingTime), closing: toClock(closingTime) })}</p>
            )}
            {status === "unavailable" && <RetryButton />}
          </div>
        </div>
      )}
    </div>
  );
}
