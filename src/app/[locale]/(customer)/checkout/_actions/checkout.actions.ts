"use server";

import { headers } from "next/headers";
import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type { CheckoutAddress } from "../_types/checkout.types";

// Anyone can call an action, so each one has to get the user from the session itself

// TODO: fetch the signed-in user's cart
export async function getServerItems(): Promise<CartItem[]> {
  return [];
}

// Newest first, so an address the customer just added is the one picked
export async function getSavedAddresses(): Promise<CheckoutAddress[]> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return [];

  const addresses = await prisma.address.findMany({
    where: { customerId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      label: true,
      formattedAddress: true,
      buildingNumber: true,
      floor: true,
      apartment: true,
      landmark: true,
      deliveryNotes: true,
      zone: { select: { deliveryFee: true, isActive: true } },
    },
  });
  return addresses.map(({ zone, ...address }) => ({
    ...address,
    deliveryFee: zone?.isActive ? zone.deliveryFee.toNumber() : null,
  }));
}
