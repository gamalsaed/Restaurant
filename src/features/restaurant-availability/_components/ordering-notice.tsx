"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useRestaurantAvailability } from "../_hooks/use-restaurant-availability";

export function RetryButton() {
  const t = useTranslations("RestaurantAvailability");
  const { refetch } = useRestaurantAvailability();
  const [isRetrying, setRetrying] = useState(false);

  async function retry() {
    setRetrying(true);
    await refetch();
    setRetrying(false);
  }

  return (
    <Button
      type="button"
      variant="link"
      className="h-auto min-w-0 px-0"
      loading={isRetrying}
      onClick={retry}
    >
      {t("retry")}
    </Button>
  );
}

// Why the buttons next to it are off. The banner isn't in sight from a dialog or the cart sheet
export function OrderingNotice({ className }: { className?: string }) {
  const t = useTranslations("RestaurantAvailability.notice");
  const { status } = useRestaurantAvailability();

  // Loading is short, the buttons say it themselves
  if (status === "open" || status === "loading") return null;

  return (
    <div
      className={cn(
        "flex flex-col items-start gap-1 rounded-lg bg-warning-surface p-3 text-[13px] leading-5 font-bold text-warning",
        className,
      )}
    >
      <p>{t(status)}</p>
      {status === "unavailable" && <RetryButton />}
    </div>
  );
}
