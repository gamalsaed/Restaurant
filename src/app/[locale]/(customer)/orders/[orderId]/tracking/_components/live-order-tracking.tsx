"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import type { CustomerOrderDetails } from "@/shared/_types/customer-order.types";
import { useTrackedOrder } from "../_hooks/use-tracked-order";
import { OrderTracking } from "./order-tracking";

// Starts with what the server rendered, then keeps it up to date while the page is open
export function LiveOrderTracking({
  customerId,
  order: initialOrder,
  timeZone,
}: {
  customerId: string;
  order: CustomerOrderDetails;
  timeZone: string;
}) {
  const t = useTranslations("OrderTrackingPage");
  const router = useRouter();
  const { order, isDenied } = useTrackedOrder(customerId, initialOrder);

  // The server page already knows where to send them: sign in, not allowed or not found
  useEffect(() => {
    if (isDenied) router.refresh();
  }, [isDenied, router]);

  // Nothing of the order stays on the screen while that happens
  if (isDenied) return <p role="status">{t("loading")}</p>;

  return <OrderTracking order={order} timeZone={timeZone} />;
}
