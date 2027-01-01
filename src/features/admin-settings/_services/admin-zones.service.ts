import "server-only";
import { area, booleanValid, feature, featureCollection, intersect, kinks } from "@turf/turf";

import prisma from "@/lib/prisma";
import { boundarySchema } from "@/shared/_schemas/delivery-zone.schema";
import { getChanges, saveAuditEvent } from "@/shared/_services/audit.service";
import type { AuditActor } from "@/shared/_types/admin-activity.types";
import { ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";
import type { AdminZone } from "../_types/admin-settings.types";
import type { ZoneUpdate } from "../_schemas/admin-settings.schema";

const fields = {
  id: true, nameAr: true, nameEn: true, isActive: true,
  deliveryFee: true, updatedAt: true, boundary: true,
} as const;

export async function getAdminZones(): Promise<AdminZone[]> {
  const rows = await prisma.deliveryZone.findMany({ select: fields, orderBy: [{ nameAr: "asc" }, { id: "asc" }] });
  return rows.map(({ deliveryFee, updatedAt, boundary, ...zone }) => ({
    ...zone, deliveryFee: deliveryFee.toFixed(2), expectedVersion: updatedAt.toISOString(),
    boundary: JSON.stringify(boundary),
    hasBoundary: boundarySchema.safeParse(boundary).success,
  }));
}

export async function editAdminZone(actor: AuditActor, input: ZoneUpdate) {
  const { id, expectedVersion, nameAr, nameEn, isActive, deliveryFee } = input;
  return prisma.$transaction(async tx => {
    // Serialize coverage changes so two overlapping areas cannot both pass the check.
    await tx.$executeRaw`LOCK TABLE "DeliveryZone" IN SHARE ROW EXCLUSIVE MODE`;
    const before = await tx.deliveryZone.findUnique({ where: { id }, select: fields });
    if (!before) throw new ServiceError("not-found", "Unknown delivery area");
    const parsed = boundarySchema.safeParse(input.boundary ?? before.boundary);
    if (before.updatedAt.toISOString() !== expectedVersion ||
        (isActive && !parsed.success)) {
      throw new ConflictError("SETTINGS_CHANGED", "Review the delivery area before saving");
    }
    if (parsed.success && (input.boundary || (isActive && !before.isActive))) {
      const shape = feature(parsed.data);
      if (JSON.stringify(parsed.data).length > 60000 || !booleanValid(shape) || !area(shape) || kinks(shape).features.length) {
        throw new ConflictError("SETTINGS_CHANGED", "Invalid coverage");
      }
      if (isActive) {
        const others = await tx.deliveryZone.findMany({
          where: { id: { not: id }, isActive: true }, select: { boundary: true },
        });
        for (const other of others) {
          const existing = boundarySchema.safeParse(other.boundary);
          if (!existing.success || intersect(featureCollection([shape, feature(existing.data)]))) {
            throw new ConflictError("SETTINGS_CHANGED", "Review overlapping areas");
          }
        }
      }
    }
    const changed = await tx.deliveryZone.updateMany({
      where: { id, updatedAt: before.updatedAt },
      data: { nameAr, nameEn, deliveryFee, isActive, boundary: input.boundary },
    });
    if (!changed.count) throw new ConflictError("SETTINGS_CHANGED", "Delivery area changed");
    await saveAuditEvent(tx, actor, {
      entity: "SETTINGS", action: "UPDATED", id, name: nameAr,
      changes: getChanges(
        { boundary: JSON.stringify(before.boundary), name: before.nameAr, nameEn: before.nameEn, price: before.deliveryFee.toFixed(2), isActive: before.isActive },
        { boundary: JSON.stringify(input.boundary ?? before.boundary), name: nameAr, nameEn, price: Number(deliveryFee).toFixed(2), isActive },
      ),
    });
    return { id };
  });
}
