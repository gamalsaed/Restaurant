import { useQuery } from "@tanstack/react-query";
import { getDeliveryZones } from "../_actions/address.actions";
import type { DeliveryStatus } from "../_types/address-editor.types";
import type { Coordinates } from "../_types/delivery-zone.types";
import { findDeliveryZone } from "../_utils/delivery-zone.utils";

export function useDeliveryStatus(location: Coordinates | null): DeliveryStatus {
  const { data: zones, isError } = useQuery({
    queryKey: ["delivery-zones"],
    queryFn: () => getDeliveryZones(),
  });

  if (zones?.length === 0) return { status: "unconfigured" };
  if (!location) return { status: "idle" };
  if (zones) return findDeliveryZone(location, zones);
  return { status: isError ? "error" : "loading" };
}
