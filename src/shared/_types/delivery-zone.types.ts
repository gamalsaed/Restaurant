import type { DeliveryZone } from "@/generated/prisma/client";

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export type DeliveryZoneOption = Pick<DeliveryZone, "id" | "nameAr" | "nameEn"> & {
  deliveryFee: number;
  // Raw JSON from the database, checked before it is used
  boundary: unknown;
};

// unconfigured: no zone has a usable boundary. ambiguous: more than one zone covers the place
export type DeliveryProblem = "unconfigured" | "outside" | "ambiguous";

export type ZoneCheck =
  | { status: "available"; zone: DeliveryZoneOption }
  | { status: DeliveryProblem };
