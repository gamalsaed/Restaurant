"use server";

import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import { routing } from "@/i18n/routing";
import prisma from "@/lib/prisma";
import { getStreet } from "../_services/address.service";
import { createAddressSchema, type AddressSchemaType } from "../_schemas/address.schema";

// Anyone can call these directly, so they check the user and the data again.
// customerId in "where" stops a customer from touching someone else's address.

export async function saveAddress(values: AddressSchemaType, id?: string) {
  const { id: customerId } = await getUser();
  // Actions can't read the locale from the URL, and the form shows these messages, not us
  const t = await getTranslations({
    locale: routing.defaultLocale,
    namespace: "AccountPage.addresses.validation",
  });
  const data = createAddressSchema(t).parse(values);

  if (id) await prisma.address.update({ where: { id, customerId }, data });
  else await prisma.address.create({ data: { ...data, customerId } });

  refresh();
}

export async function deleteAddress(id: string) {
  const { id: customerId } = await getUser();
  await prisma.address.delete({ where: { id, customerId } });

  refresh();
}

export async function findStreet(latitude: number, longitude: number, locale: string) {
  await getUser();
  // 4 digits is about 10 meters, so nearby requests share the same cached answer
  return getStreet(latitude.toFixed(4), longitude.toFixed(4), locale);
}
