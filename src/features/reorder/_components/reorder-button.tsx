"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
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

  return (
    <>
      <Button
        variant={variant}
        className={className}
        onClick={start}
        loading={isPending}
        disabled={!isLoaded}
      >
        {t("button")}
      </Button>
      {review && <ReorderDialog review={review} onConfirm={confirm} onCancel={cancel} />}
    </>
  );
}
