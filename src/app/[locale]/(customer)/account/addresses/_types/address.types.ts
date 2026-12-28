import type { Address } from "@/shared/_types/address.types";

export type AddressActionResult = { error: "invalid" | "failed" | null };

export type EditAddressProps = {
  id: string;
};

export type DeleteAddressButtonProps = Pick<Address, "id" | "label">;
