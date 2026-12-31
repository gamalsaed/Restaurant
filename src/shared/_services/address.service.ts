import "server-only";

import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { AddressChanges, AddressData } from "../_schemas/address.schema";
import type { Address, SaveAddressOptions, VersionedAddress } from "../_types/address.types";
import type { Coordinates } from "../_types/delivery-zone.types";
import { ServiceError } from "../_utils/service-error.utils";
import { requireDeliveryZone, resolveDeliveryZone } from "./delivery-zone.service";

// customerId must come from requireCustomer, never from the request. The one exception is an admin
// reading a customer's addresses, after requireAdmin and the customer check.
// It is in every "where", so a customer can't reach someone else's address

const addressSelect = {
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
  zone: { select: { deliveryFee: true, isActive: true } },
} satisfies Prisma.AddressSelect;

type AddressRow = Prisma.AddressGetPayload<{ select: typeof addressSelect }>;

function toAddress({ zone, ...address }: AddressRow): Address {
  return {
    ...address,
    latitude: address.latitude.toNumber(),
    longitude: address.longitude.toNumber(),
    deliveryFee: zone?.isActive ? zone.deliveryFee.toNumber() : null,
  };
}

// Only checkout needs the version, the other callers keep the plain address
const versionedSelect = { ...addressSelect, updatedAt: true } satisfies Prisma.AddressSelect;

type VersionedRow = Prisma.AddressGetPayload<{ select: typeof versionedSelect }>;

const toVersionedAddress = ({ updatedAt, ...address }: VersionedRow): VersionedAddress => ({
  ...toAddress(address),
  version: updatedAt.toISOString(),
});

// The zone sets the delivery fee, so it always comes from the location and never from the client
async function getZoneId(location: Coordinates, { requireDelivery = true }: SaveAddressOptions) {
  if (requireDelivery) return (await requireDeliveryZone(location)).id;

  const delivery = await resolveDeliveryZone(location);
  return delivery.status === "available" ? delivery.zone.id : null;
}

// Prisma gives P2025 when no row matches. A missing address and someone else's look the same,
// so nobody can tell which ids exist
function toServiceError(error: unknown) {
  const isMissing =
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
  return isMissing ? new ServiceError("not-found", "Address not found") : error;
}

export async function getCustomerAddresses(
  customerId: string,
  order: "newest" | "oldest" = "newest",
): Promise<Address[]> {
  const addresses = await prisma.address.findMany({
    where: { customerId },
    orderBy: { createdAt: order === "newest" ? "desc" : "asc" },
    select: addressSelect,
  });
  return addresses.map(toAddress);
}

export async function getCustomerAddress(
  customerId: string,
  id: string,
  db: Prisma.TransactionClient = prisma,
): Promise<Address | null> {
  const address = await db.address.findUnique({
    where: { id, customerId },
    select: addressSelect,
  });
  return address && toAddress(address);
}

export async function getCheckoutAddresses(customerId: string): Promise<VersionedAddress[]> {
  const addresses = await prisma.address.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    select: versionedSelect,
  });
  return addresses.map(toVersionedAddress);
}

// The location and the version come from one row, so they always belong together
export async function getVersionedAddress(
  customerId: string,
  id: string,
  db: Prisma.TransactionClient = prisma,
): Promise<VersionedAddress | null> {
  const address = await db.address.findUnique({
    where: { id, customerId },
    select: versionedSelect,
  });
  return address && toVersionedAddress(address);
}

// Until the transaction ends the address can't be edited or deleted
export async function lockCustomerAddress(
  tx: Prisma.TransactionClient,
  customerId: string,
  id: string,
) {
  await tx.$queryRaw`SELECT "id" FROM "Address" WHERE "id" = ${id} AND "customerId" = ${customerId} FOR SHARE`;
}

export async function createCustomerAddress(
  customerId: string,
  data: AddressData,
  options: SaveAddressOptions = {},
): Promise<Address> {
  const zoneId = await getZoneId(data, options);

  const address = await prisma.address.create({
    data: { ...data, customerId, zoneId },
    select: addressSelect,
  });
  return toAddress(address);
}

export async function updateCustomerAddress(
  customerId: string,
  id: string,
  data: AddressChanges,
  options: SaveAddressOptions = {},
): Promise<Address> {
  const { latitude, longitude } = data;
  // Undefined keeps the old zone, which is only right when the place didn't change
  const zoneId =
    latitude !== undefined && longitude !== undefined
      ? await getZoneId({ latitude, longitude }, options)
      : undefined;

  try {
    const address = await prisma.address.update({
      where: { id, customerId },
      data: { ...data, zoneId },
      select: addressSelect,
    });
    return toAddress(address);
  } catch (error) {
    throw toServiceError(error);
  }
}

export async function deleteCustomerAddress(customerId: string, id: string) {
  try {
    await prisma.address.delete({ where: { id, customerId } });
  } catch (error) {
    throw toServiceError(error);
  }
}
