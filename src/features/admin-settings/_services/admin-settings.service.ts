import "server-only";

import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { ConflictError } from "@/shared/_utils/service-error.utils";
import {
  newSettingsSchema,
  savedHoursSchema,
  savedLocationSchema,
  type SettingsChanges,
  type SettingsUpdate,
} from "../_schemas/admin-settings.schema";
import type { AdminSettings, ConfiguredSettings } from "../_types/admin-settings.types";

const settingsSelect = {
  nameAr: true,
  nameEn: true,
  phoneNumber: true,
  contactEmail: true,
  addressAr: true,
  addressEn: true,
  currency: true,
  timezone: true,
  isOpen: true,
  openingTime: true,
  closingTime: true,
  minimumOrderAmount: true,
  latitude: true,
  longitude: true,
  formattedAddress: true,
  pricePerKm: true,
  minimumDeliveryFee: true,
  notifyNewOrders: true,
  notifyDeliveryOutcome: true,
  updatedAt: true,
} satisfies Prisma.RestaurantSettingsSelect;

type SettingsRow = Prisma.RestaurantSettingsGetPayload<{ select: typeof settingsSelect }>;

const where = { id: "restaurant" };

function toAdminSettings({ updatedAt, ...settings }: SettingsRow): ConfiguredSettings {
  return {
    ...settings,
    isConfigured: true,
    minimumOrderAmount: settings.minimumOrderAmount.toFixed(2),
    latitude: settings.latitude?.toNumber() ?? null,
    longitude: settings.longitude?.toNumber() ?? null,
    pricePerKm: settings.pricePerKm?.toFixed(2) ?? null,
    minimumDeliveryFee: settings.minimumDeliveryFee?.toFixed(2) ?? null,
    version: updatedAt.toISOString(),
  };
}

// Only the groups being changed, so something odd in another one can't block this save
function checkRules(changes: SettingsChanges, saved: SettingsRow | null) {
  const { openingTime, closingTime, latitude, formattedAddress } = changes;
  // null is a new value, only a missing one keeps what is saved
  const merged = <T,>(sent: T | undefined, kept: T | null | undefined) =>
    sent === undefined ? (kept ?? null) : sent;

  if (openingTime !== undefined || closingTime !== undefined) {
    savedHoursSchema.parse({
      openingTime: merged(openingTime, saved?.openingTime),
      closingTime: merged(closingTime, saved?.closingTime),
    });
  }

  if (latitude !== undefined || formattedAddress !== undefined) {
    savedLocationSchema.parse({
      hasLocation: latitude === undefined ? saved?.latitude != null : latitude !== null,
      formattedAddress: merged(
        formattedAddress,
        // Taking the location away takes its address too
        latitude === null ? null : saved?.formattedAddress,
      ),
    });
  }
}

const changedError = () =>
  new ConflictError("SETTINGS_CHANGED", "The settings were changed by someone else");

const hasCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

// Check requireAdmin before calling any of these

export async function getAdminSettings(): Promise<AdminSettings> {
  const settings = await prisma.restaurantSettings.findUnique({ where, select: settingsSelect });
  return settings ? toAdminSettings(settings) : { isConfigured: false, version: null };
}

export async function updateAdminSettings({
  expectedVersion,
  ...changes
}: SettingsUpdate): Promise<ConfiguredSettings> {
  const saved = await prisma.restaurantSettings.findUnique({ where, select: settingsSelect });
  // null means the admin saw no settings yet
  if ((saved?.updatedAt.toISOString() ?? null) !== expectedVersion) throw changedError();

  checkRules(changes, saved);
  // The old address would describe a place that isn't on the map anymore
  const data = changes.latitude === null ? { ...changes, formattedAddress: null } : changes;

  if (!saved) {
    const { nameAr } = newSettingsSchema.parse(data);
    try {
      // The database fills in the rest: Cairo time, EGP, open, no minimum
      const created = await prisma.restaurantSettings.create({
        data: { ...data, ...where, nameAr },
        select: settingsSelect,
      });
      return toAdminSettings(created);
    } catch (error) {
      // Another save made them first
      if (hasCode(error, "P2002")) throw changedError();
      throw error;
    }
  }

  try {
    // The version is checked in the same query, so two saves at once can't both pass
    const updated = await prisma.restaurantSettings.update({
      where: { ...where, updatedAt: saved.updatedAt },
      data,
      select: settingsSelect,
    });
    return toAdminSettings(updated);
  } catch (error) {
    // P2025 means no row has that date anymore
    if (hasCode(error, "P2025")) throw changedError();
    throw error;
  }
}
