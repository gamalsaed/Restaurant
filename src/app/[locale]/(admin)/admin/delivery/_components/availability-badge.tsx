import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { DriverAvailability } from "@/features/admin-orders/_types/admin-order-drivers.types";

const variants = { AVAILABLE: "success", BUSY: "warning", UNAVAILABLE: "neutral" } as const;

export function AvailabilityBadge({ availability }: { availability: DriverAvailability }) {
  const t = useTranslations("Admin.Drivers.Availability");

  return (
    <Badge variant={variants[availability]} className="h-6 rounded-md px-2">
      <span aria-hidden="true" className="size-1.25 rounded-full bg-current" />
      {t(availability)}
    </Badge>
  );
}
