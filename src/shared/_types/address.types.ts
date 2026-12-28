import type { Address as PrismaAddress } from "@/generated/prisma/client";

export type Address = Pick<
  PrismaAddress,
  | "id"
  | "label"
  | "formattedAddress"
  | "buildingNumber"
  | "floor"
  | "apartment"
  | "landmark"
  | "deliveryNotes"
> & {
  // Prisma returns a Decimal, which can't be passed to client components
  latitude: number;
  longitude: number;
  // Comes from the address zone, null when it has no active zone
  deliveryFee: number | null;
};

export type SaveAddressOptions = {
  // False lets the customer keep an address we don't deliver to. It is saved without a zone
  requireDelivery?: boolean;
};
