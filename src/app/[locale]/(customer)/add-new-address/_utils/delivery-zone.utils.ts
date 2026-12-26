import { booleanPointInPolygon, point } from "@turf/turf";
import { boundarySchema } from "../_schema/address.schema";
import type { DeliveryZoneOption, ZoneCheck } from "../_types/address.types";
import type { Coordinates } from "../_types/map.types";
import { toLngLat } from "./coordinates.utils";

// Runs in the browser for quick feedback, and again on the server before saving
export function findDeliveryZone(location: Coordinates, zones: DeliveryZoneOption[]): ZoneCheck {
  const usableZones = zones.flatMap((zone) => {
    const boundary = boundarySchema.safeParse(zone.boundary);
    return boundary.success ? [{ zone, boundary: boundary.data }] : [];
  });
  if (usableZones.length === 0) return { status: "unconfigured" };

  const place = point(toLngLat(location));
  const matches = usableZones.filter(({ boundary }) => booleanPointInPolygon(place, boundary));

  if (matches.length === 0) return { status: "outside" };
  // Zones have different fees and there is no rule for which one wins, so don't pick for them
  if (matches.length > 1) return { status: "ambiguous" };
  return { status: "available", zone: matches[0].zone };
}
