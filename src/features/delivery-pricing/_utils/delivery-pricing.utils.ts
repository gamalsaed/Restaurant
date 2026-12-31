import { Prisma } from "@/generated/prisma/client";
import type { Coordinates } from "@/shared/_types/delivery-zone.types";
import { DeliveryPricingError } from "@/shared/_utils/service-error.utils";
import type {
  DeliveryFeeInput,
  DeliveryQuote,
  DistancePricing,
  PricingSettings,
  QuoteInputs,
} from "../_types/delivery-pricing.types";

// The most a Decimal(12, 2) column can hold
const maxAmount = new Prisma.Decimal("9999999999.99");

export const isSavableAmount = (amount: Prisma.Decimal) =>
  amount.isFinite() && amount.greaterThanOrEqualTo(0) && amount.lessThanOrEqualTo(maxAmount);

// Whole pounds only. The minimum is the lowest price, it is never added on top.
// The distance is not rounded, only the money is
export function calculateDeliveryFee({
  distanceMeters,
  pricePerKm,
  minimumDeliveryFee,
}: DeliveryFeeInput) {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
    throw new DeliveryPricingError("INVALID_DISTANCE");
  }
  if (!isSavableAmount(pricePerKm) || !isSavableAmount(minimumDeliveryFee)) {
    throw new DeliveryPricingError("INVALID_PRICING_CONFIGURATION");
  }

  const byDistance = pricePerKm.times(distanceMeters).dividedBy(1000);
  // The minimum is rounded up, so the fee can't end below it
  const fee = Prisma.Decimal.max(
    minimumDeliveryFee.ceil(),
    byDistance.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP),
  );
  if (!isSavableAmount(fee)) throw new DeliveryPricingError("INVALID_DELIVERY_FEE");
  return fee;
}

// null is "not set", 0 is a real value
export function getDistancePricing(settings: PricingSettings | null): DistancePricing {
  if (!settings) return { status: "none" };

  const { latitude, longitude, pricePerKm, minimumDeliveryFee } = settings;
  if (pricePerKm === null && minimumDeliveryFee === null) return { status: "none" };
  if (
    latitude === null ||
    longitude === null ||
    pricePerKm === null ||
    minimumDeliveryFee === null
  ) {
    return { status: "partial" };
  }
  // Before any routing request is spent on it
  if (!isSavableAmount(pricePerKm) || !isSavableAmount(minimumDeliveryFee)) {
    throw new DeliveryPricingError("INVALID_PRICING_CONFIGURATION");
  }

  return {
    status: "complete",
    origin: { latitude: latitude.toNumber(), longitude: longitude.toNumber() },
    pricePerKm,
    minimumDeliveryFee,
  };
}

const isSamePlace = (first: Coordinates, second: Coordinates) =>
  first.latitude === second.latitude && first.longitude === second.longitude;

// True while what the quote was worked out from is still what is saved
export function isQuoteCurrent(quote: DeliveryQuote, { destination, zone, pricing }: QuoteInputs) {
  if (quote.zone.id !== zone.id || !isSamePlace(quote.destination, destination)) return false;
  if (quote.pricingSource === "ZONE") {
    return pricing.status !== "complete" && quote.deliveryFee.equals(zone.deliveryFee);
  }
  return (
    pricing.status === "complete" &&
    isSamePlace(quote.origin, pricing.origin) &&
    quote.pricePerKm.equals(pricing.pricePerKm) &&
    quote.minimumDeliveryFee.equals(pricing.minimumDeliveryFee)
  );
}
