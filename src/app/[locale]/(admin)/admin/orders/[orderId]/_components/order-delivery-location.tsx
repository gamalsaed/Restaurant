import { useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminOrderAddress } from "@/features/admin-orders/_types/admin-order-details.types";
import { mapTilerKey } from "@/shared/_utils/geocoding.utils";
import { getExtraPlaces } from "../_utils/order-details.utils";
import { OrderSection } from "./order-section";

// The map is big and needs the browser, so it loads by itself.
// If its code can't load, only the map is missing and not the whole page
const LocationMap = dynamic(
  () =>
    import("@/shared/components/location-map").then(
      ({ LocationMap }) => LocationMap,
      () => MapUnavailable,
    ),
  { ssr: false, loading: () => <Skeleton className="h-34 rounded-lg" /> },
);

function MapUnavailable() {
  const t = useTranslations("Admin.Orders.Details.Location");

  return (
    <p className="flex h-34 items-center justify-center rounded-lg bg-muted px-4 text-center text-xs text-muted-foreground">
      {t("mapUnavailable")}
    </p>
  );
}

export function OrderDeliveryLocation({ address }: { address: AdminOrderAddress | null }) {
  const t = useTranslations("Admin.Orders.Details.Location");
  const [hasFailed, setHasFailed] = useState(false);

  if (!address) {
    return (
      <OrderSection title={t("title")}>
        <p className="text-muted-foreground">{t("noAddress")}</p>
      </OrderSection>
    );
  }

  const { landmark, zoneName } = getExtraPlaces(address);
  const { buildingNumber, floor, apartment } = address;
  const details = [
    buildingNumber && t("building", { value: buildingNumber }),
    floor && t("floor", { value: floor }),
    apartment && t("apartment", { value: apartment }),
    landmark,
    zoneName && t("zone", { value: zoneName }),
  ].filter(Boolean);

  return (
    <OrderSection title={t("title")}>
      <p className="-mt-4 mb-4 text-[13px] text-muted-foreground md:-mt-7 md:mb-6">
        {t("mapNote")}
      </p>
      {mapTilerKey && !hasFailed ? (
        <LocationMap
          // The map only reads its position once
          key={`${address.latitude},${address.longitude}`}
          latitude={address.latitude}
          longitude={address.longitude}
          title={t("map")}
          onError={() => setHasFailed(true)}
        />
      ) : (
        <MapUnavailable />
      )}
      <p className="mt-3 font-bold wrap-anywhere">
        <bdi>{address.formattedAddress}</bdi>
      </p>
      {details.length > 0 && (
        <p className="mt-1.5 text-[13px] text-muted-foreground wrap-anywhere">
          {details.join(" · ")}
        </p>
      )}
    </OrderSection>
  );
}
