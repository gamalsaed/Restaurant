"use server";

import { refresh } from "next/cache";
import { requireCustomer } from "@/lib/api-auth";
import { ApiError } from "@/lib/api-error";
import {
  addressIdSchema,
  addressSchema,
  addressSourceSchema,
  type AddressData,
  type AddressSource,
} from "../_schemas/address.schema";
import { createCustomerAddress, updateCustomerAddress } from "../_services/address.service";
import { getActiveDeliveryZones } from "../_services/delivery-zone.service";
import type { SaveAddressResult } from "../_types/address-editor.types";
import { ServiceError } from "../_utils/service-error.utils";

// Public: where we deliver and the fees are the same for everyone
export async function getDeliveryZones() {
  return getActiveDeliveryZones();
}

// The form stays open on these, so the customer doesn't lose what they typed
function toSaveResult(error: unknown): SaveAddressResult {
  if (error instanceof ApiError) {
    return { error: error.status === 403 ? "forbidden" : "unauthorized" };
  }
  if (error instanceof ServiceError) return { error: error.code };
  throw error;
}

// Protected, customers only
export async function createAddress(
  input: AddressData,
  from: AddressSource,
): Promise<SaveAddressResult> {
  try {
    const { id: customerId } = await requireCustomer();
    const values = addressSchema.safeParse(input);
    const source = addressSourceSchema.safeParse(from);
    if (!values.success || !source.success) return { error: "invalid" };

    // The address book also keeps places we don't deliver to
    const requireDelivery = source.data === "checkout";
    await createCustomerAddress(customerId, values.data, { requireDelivery });
  } catch (error) {
    return toSaveResult(error);
  }

  refresh();
  return { error: null };
}

// Protected, customers only
export async function updateAddress(id: string, input: AddressData): Promise<SaveAddressResult> {
  try {
    const { id: customerId } = await requireCustomer();
    const values = addressSchema.safeParse(input);
    const addressId = addressIdSchema.safeParse(id);
    if (!values.success || !addressId.success) return { error: "invalid" };

    await updateCustomerAddress(customerId, addressId.data, values.data, {
      requireDelivery: false,
    });
  } catch (error) {
    return toSaveResult(error);
  }

  // Also drops the old copy of the page that "back" would open
  refresh();
  return { error: null };
}
