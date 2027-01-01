import "server-only";

import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { getVersionedAddress } from "@/shared/_services/address.service";
import { requireDeliveryZone } from "@/shared/_services/delivery-zone.service";
import { DeliveryPricingError, ServiceError } from "@/shared/_utils/service-error.utils";
import { coordinatesSchema } from "../_schemas/routing.schema";
import type { DeliveryQuote, QuoteInputs, QuoteRequest } from "../_types/delivery-pricing.types";
import {
  calculateDeliveryFee,
  getDistancePricing,
  isSavableAmount,
} from "../_utils/delivery-pricing.utils";
import { getDrivingDistance } from "./routing.service";

// Check requireCustomer before calling these. customerId comes from the session, never from the request

// New routing requests one customer may cause. Counted in this server instance's memory only
const maxRoutingRequests = 10;
const limitWindow = 10 * 60 * 1000;
const maxTrackedCustomers = 1000;
const routingRequests = new Map<string, number[]>();

function countRoutingRequest(customerId: string) {
  const now = Date.now();
  const recent = (routingRequests.get(customerId) ?? []).filter((time) => now - time < limitWindow);
  if (recent.length >= maxRoutingRequests) {
    const seconds = Math.ceil((recent[0] + limitWindow - now) / 1000);
    throw new DeliveryPricingError("ROUTING_RATE_LIMITED", seconds);
  }

  // Delete first, so the customer who asked longest ago stays at the front
  routingRequests.delete(customerId);
  routingRequests.set(customerId, [...recent, now]);
  if (routingRequests.size > maxTrackedCustomers) {
    const [oldest] = routingRequests.keys();
    routingRequests.delete(oldest);
  }
}

// Everything a quote depends on, only from the database. An order transaction can read it again
// to see that nothing changed since the quote
export async function readQuoteInputs(
  { customerId, addressId, destination: supplied }: QuoteRequest,
  db: Prisma.TransactionClient = prisma,
): Promise<QuoteInputs> {
  const settings = await db.restaurantSettings.findUnique({
    where: { id: "restaurant" },
    select: { latitude: true, longitude: true, pricePerKm: true, minimumDeliveryFee: true },
  });
  const address = supplied ?? await getVersionedAddress(customerId, addressId, db);
  // A missing address and someone else's look the same
  if (!address) throw new ServiceError("not-found", "Address not found");

  const destination = { latitude: address.latitude, longitude: address.longitude };
  if (!coordinatesSchema.safeParse(destination).success) {
    throw new DeliveryPricingError("INVALID_CUSTOMER_LOCATION");
  }
  // The zone decides whether we deliver at all, whatever the price would be
  const zone = await requireDeliveryZone(destination, db);

  return {
    destination,
    addressVersion: address.version,
    zone,
    pricing: getDistancePricing(settings),
  };
}

// Can wait seconds for the routing provider, so never call it inside a database transaction
export async function getDeliveryQuote(request: QuoteRequest): Promise<DeliveryQuote> {
  const { destination, addressVersion, zone, pricing } = await readQuoteInputs(request);
  const place = {
    destination,
    addressVersion,
    zone: { id: zone.id, nameAr: zone.nameAr, nameEn: zone.nameEn },
  };

  if (pricing.status !== "complete") {
    const deliveryFee = new Prisma.Decimal(zone.deliveryFee);
    if (!isSavableAmount(deliveryFee)) throw new DeliveryPricingError("INVALID_DELIVERY_FEE");
    return {
      ...place,
      pricingSource: "ZONE",
      deliveryFee,
      distanceMeters: null,
      origin: null,
      pricePerKm: null,
      minimumDeliveryFee: null,
    };
  }

  const { origin, pricePerKm, minimumDeliveryFee } = pricing;
  // A routing failure goes to the caller, the zone fee is not a stand-in for it
  const distanceMeters = await getDrivingDistance(origin, destination, () =>
    countRoutingRequest(request.customerId),
  );
  return {
    ...place,
    pricingSource: "DISTANCE",
    deliveryFee: calculateDeliveryFee({ distanceMeters, pricePerKm, minimumDeliveryFee }),
    distanceMeters,
    origin,
    pricePerKm,
    minimumDeliveryFee,
  };
}
