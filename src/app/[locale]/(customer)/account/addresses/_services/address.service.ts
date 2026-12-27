import { cacheLife } from "next/cache";
import prisma from "@/lib/prisma";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import type { Address, StreetResponse } from "../_types/address.types";

export async function getAddresses(): Promise<Address[]> {
  const { id: customerId } = await getUser();

  const addresses = await prisma.address.findMany({
    where: { customerId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      label: true,
      formattedAddress: true,
      latitude: true,
      longitude: true,
      buildingNumber: true,
      floor: true,
      apartment: true,
      landmark: true,
      deliveryNotes: true,
    },
  });

  return addresses.map((address) => ({
    ...address,
    latitude: address.latitude.toNumber(),
    longitude: address.longitude.toNumber(),
  }));
}

// Turns a location into a written address with OpenStreetMap (free, no key).
// It allows one request per second for the whole site, so answers are cached.
// https://operations.osmfoundation.org/policies/nominatim/
export async function getStreet(latitude: string, longitude: string, locale: string) {
  "use cache";
  cacheLife("days");

  const params = new URLSearchParams({
    format: "jsonv2",
    lat: latitude,
    lon: longitude,
    "accept-language": locale,
  });
  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
    // They block requests that don't say which app is calling
    headers: { "User-Agent": "restaurant-address-form/1.0" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Address lookup failed: ${response.status}`);

  const { address = {} }: StreetResponse = await response.json();
  const city = address.city ?? address.town ?? address.village ?? address.state;
  // In Alexandria the district comes as "hamlet"
  const district = address.suburb ?? address.hamlet;
  const parts = [address.road, address.neighbourhood, district, city].filter(Boolean);
  if (parts.length === 0) throw new Error("No address at this location");

  return parts.join(locale === "ar" ? "، " : ", ");
}
