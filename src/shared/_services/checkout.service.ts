import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import {
  checkoutInputSchema,
  customerContactSchema,
  type CheckoutInput,
} from "../_schemas/checkout.schema";
import type { CheckoutRequest, CheckoutResult } from "../_types/checkout.types";
import { priceCheckout } from "../_utils/checkout-pricing.utils";
import { CheckoutError, ServiceError, type CheckoutErrorCode } from "../_utils/service-error.utils";
import { getCustomerAddress } from "./address.service";
import { getCheckoutProducts } from "./checkout-catalog.service";
import { requireDeliveryZone } from "./delivery-zone.service";

const itemProblems = new Map<unknown, CheckoutErrorCode>([
  ["quantity", "INVALID_QUANTITY"],
  ["weightGrams", "INVALID_WEIGHT"],
  ["variantId", "INVALID_VARIANT"],
  ["extraSlugs", "INVALID_EXTRA"],
]);

// Problems the customer can fix in the cart get their own code, the rest is a bad request
function parseInput(input: unknown): CheckoutInput {
  const result = checkoutInputSchema.safeParse(input);
  if (result.success) return result.data;

  const [{ code, path }] = result.error.issues;
  const [list, index, field] = path;
  if (list === "items") {
    if (path.length === 1 && code === "too_small") throw new CheckoutError("EMPTY_CART");
    const problem = itemProblems.get(field);
    if (problem && typeof index === "number") throw new CheckoutError(problem, index);
  }
  throw result.error;
}

async function getContact(customerId: string, db: Prisma.TransactionClient) {
  const customer = await db.user.findUnique({
    where: { id: customerId },
    select: { name: true, phoneNumber: true },
  });
  const contact = customerContactSchema.safeParse(customer);
  if (!contact.success) throw new CheckoutError("CUSTOMER_INFO_INCOMPLETE");

  return contact.data;
}

// Only reads, it never saves anything. Check requireCustomer before calling it.
// Pass a transaction as db to check and save the order together
export async function validateAndPriceCheckout(
  { customerId, input }: CheckoutRequest,
  db: Prisma.TransactionClient = prisma,
): Promise<CheckoutResult> {
  const { addressId, items, ...details } = parseInput(input);
  const contact = await getContact(customerId, db);

  const address = await getCustomerAddress(customerId, addressId, db);
  // A missing address and someone else's look the same
  if (!address) throw new ServiceError("not-found", "Address not found");

  // The saved zone and fee can be old, so find the zone again from the location
  const { formattedAddress, latitude, longitude } = address;
  const zone = await requireDeliveryZone({ latitude, longitude }, db);

  const products = await getCheckoutProducts(
    items.map(({ productSlug }) => productSlug),
    db,
  );
  // One time for the whole order, so a discount can't end between two items
  const prices = priceCheckout(items, products, zone.deliveryFee, Date.now());

  return {
    ...prices,
    customerId,
    customerName: contact.name,
    customerPhone: contact.phoneNumber,
    // The only way to pay for now
    paymentMethod: "CASH_ON_DELIVERY",
    // The details are for this order only, the saved address stays as it is
    deliveryAddress: { formattedAddress, latitude, longitude, ...details },
    zone: { id: zone.id, nameAr: zone.nameAr, nameEn: zone.nameEn },
  };
}
