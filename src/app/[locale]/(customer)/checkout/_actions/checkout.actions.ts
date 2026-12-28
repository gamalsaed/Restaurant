"use server";

import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import { requireCustomer } from "@/lib/api-auth";
import { getCustomerAddresses } from "@/shared/_services/address.service";

// Anyone can call an action, so each one has to get the user from the session itself

// Public for now, it returns nothing private. Use requireCustomer when it reads the real cart
// TODO: fetch the signed-in user's cart
export async function getServerItems(): Promise<CartItem[]> {
  return [];
}

// Protected, customers only. Newest first, so an address the customer just added is the one picked
export async function getSavedAddresses() {
  const { id: customerId } = await requireCustomer();
  return getCustomerAddresses(customerId, "newest");
}
