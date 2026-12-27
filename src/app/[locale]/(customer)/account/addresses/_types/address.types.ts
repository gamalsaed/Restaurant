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
};

// The parts we use from the OpenStreetMap answer
export type StreetResponse = {
  address?: Partial<
    Record<
      "road" | "neighbourhood" | "suburb" | "hamlet" | "city" | "town" | "village" | "state",
      string
    >
  >;
};

export type AddressFormProps = {
  // Empty when adding a new address
  address?: Address;
};

export type EditAddressProps = {
  id: string;
};

export type DeleteAddressButtonProps = Pick<Address, "id" | "label">;
