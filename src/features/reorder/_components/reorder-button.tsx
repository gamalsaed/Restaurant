"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import { useReorder } from "../_hooks/use-reorder";
import { ReorderDialog } from "./reorder-dialog";

// The tracking page and the order details page share it. Only for delivered orders
export function ReorderButton({
  orderId,
  variant,
  className,
}: {
  orderId: string;
  variant?: "default" | "outline";
  className?: string;
}) {
  const t = useTranslations("OrderTrackingPage.reorder");
  const { start, confirm, cancel, review, isPending, isLoaded } = useReorder(orderId);
  const tNotice = useTranslations("RestaurantAvailability.notice");
  const { status } = useRestaurantAvailability();
  const reasonId = useId();
  const reason = status === "open" || status === "loading" ? null : tNotice(status);

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Button
          variant={variant}
          className={className}
          onClick={start}
          loading={isPending}
          disabled={!isLoaded || status !== "open"}
          aria-describedby={reason ? reasonId : undefined}
        >
          {t("button")}
        </Button>
        {reason && (
          <p id={reasonId} className="max-w-72 text-xs leading-4.5 text-muted-foreground">
            {reason}
          </p>
        )}
      </div>
      {review && <ReorderDialog review={review} onConfirm={confirm} onCancel={cancel} />}
    </>
  );
}
