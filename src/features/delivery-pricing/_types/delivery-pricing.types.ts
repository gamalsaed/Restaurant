import type { Prisma } from "@/generated/prisma/client";
import type { Coordinates, DeliveryZoneOption } from "@/shared/_types/delivery-zone.types";

export type PricingSettings = {
  latitude: Prisma.Decimal | null;
  longitude: Prisma.Decimal | null;
  pricePerKm: Prisma.Decimal | null;
  minimumDeliveryFee: Prisma.Decimal | null;
};

export type DistancePricing =
  // No price is set
  | { status: "none" }
  // Some of it is set, so the zones still give the fee
  | { status: "partial" }
  | {
      status: "complete";
      origin: Coordinates;
      pricePerKm: Prisma.Decimal;
      minimumDeliveryFee: Prisma.Decimal;
    };

export type DeliveryFeeInput = {
  distanceMeters: number;
  pricePerKm: Prisma.Decimal;
  minimumDeliveryFee: Prisma.Decimal;
};

export type QuoteRequest = {
  destination?: { latitude: number; longitude: number; version: string };
  customerId: string;
  addressId: string;
};

export type QuoteInputs = {
  destination: Coordinates;
  // Of the saved address the destination was read from
  addressVersion: string;
  zone: DeliveryZoneOption;
  pricing: DistancePricing;
};

// Server only, it holds Decimals. Besides the fee it keeps what it was worked out from,
// so it can be compared with the database before an order is saved
export type DeliveryQuote = {
  deliveryFee: Prisma.Decimal;
  zone: Pick<DeliveryZoneOption, "id" | "nameAr" | "nameEn">;
  destination: Coordinates;
  addressVersion: string;
} & (
  | {
      pricingSource: "ZONE";
      distanceMeters: null;
      origin: null;
      pricePerKm: null;
      minimumDeliveryFee: null;
    }
  | {
      pricingSource: "DISTANCE";
      distanceMeters: number;
      origin: Coordinates;
      pricePerKm: Prisma.Decimal;
      minimumDeliveryFee: Prisma.Decimal;
    }
);

// What the quote API sends. The checkout screen doesn't show the distance
export type DeliveryQuoteData = {
  addressId: string;
  addressVersion: string;
  pricingSource: "ZONE" | "DISTANCE";
  distanceMeters: number | null;
  deliveryFee: string;
};

export type DeliveryQuoteResponse = { success: true; data: DeliveryQuoteData };
