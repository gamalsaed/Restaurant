"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useReorder } from "../_hooks/use-reorder";

export function ReorderButton({ orderId }: { orderId: string }) {
  const t = useTranslations("OrderTrackingPage.reorder");
  const { start, isPending, isLoaded } = useReorder(orderId);

  return (
    <Button onClick={start} loading={isPending} disabled={!isLoaded}>
      {t("button")}
    </Button>
  );
}
