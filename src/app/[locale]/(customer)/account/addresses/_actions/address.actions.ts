"use server";

import { refresh } from "next/cache";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import { addressIdSchema } from "@/shared/_schemas/address.schema";
import { deleteCustomerAddress } from "@/shared/_services/address.service";
import { ServiceError } from "@/shared/_utils/service-error.utils";
import type { AddressActionResult } from "../_types/address.types";

// Protected, customers only. Anyone can call this directly, so it checks the user and the id again
export async function deleteAddress(id: string): Promise<AddressActionResult> {
  const { id: customerId } = await getUser();
  const addressId = addressIdSchema.safeParse(id);
  if (!addressId.success) return { error: "invalid" };

  try {
    await deleteCustomerAddress(customerId, addressId.data);
  } catch (error) {
    if (error instanceof ServiceError) return { error: "failed" };
    throw error;
  }

  refresh();
  return { error: null };
}
