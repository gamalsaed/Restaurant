import "server-only";

import { getToday } from "@/app/[locale]/(admin)/admin/orders/_utils/orders-filters.utils";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { AuditActor } from "../_types/admin-activity.types";
import type {
  AdminCoupon,
  CouponState,
  CreateCouponData,
  UpdateCouponData,
} from "../_types/admin-coupons.types";
import { ConflictError, ServiceError } from "../_utils/service-error.utils";
import { getChanges, saveAuditEvent } from "./audit.service";
import { usesCoupon } from "./coupon.service";

// Check requireAdmin("coupons.manage") before calling any of these. The actor must come from it too

const couponSelect = {
  id: true,
  code: true,
  type: true,
  value: true,
  maxDiscount: true,
  minimumOrder: true,
  startsOn: true,
  endsOn: true,
  maxUses: true,
  maxUsesPerCustomer: true,
  isActive: true,
  updatedAt: true,
  _count: { select: { orders: { where: usesCoupon } } },
} satisfies Prisma.CouponSelect;

type CouponRow = Prisma.CouponGetPayload<{ select: typeof couponSelect }>;

function getState({ isActive, startsOn, endsOn }: Pick<AdminCoupon, "isActive" | "startsOn" | "endsOn">, today: string): CouponState {
  if (!isActive) return "DISABLED";
  if (today < startsOn) return "UPCOMING";
  return today > endsOn ? "EXPIRED" : "ACTIVE";
}

function toAdminCoupon({ _count, updatedAt, ...row }: CouponRow, today: string): AdminCoupon {
  const coupon = {
    ...row,
    startsOn: row.startsOn.toISOString().slice(0, 10),
    endsOn: row.endsOn.toISOString().slice(0, 10),
  };
  return {
    ...coupon,
    state: getState(coupon, today),
    uses: _count.orders,
    version: updatedAt.toISOString(),
  };
}

// The code is the name of the entry
const getAuditValues = (coupon: AdminCoupon) => ({
  couponPercent: coupon.type === "PERCENT" ? coupon.value : null,
  couponAmount: coupon.type === "FIXED" ? coupon.value : null,
  couponMaxDiscount: coupon.maxDiscount,
  minimumOrderAmount: coupon.minimumOrder,
  couponStartsOn: coupon.startsOn,
  couponEndsOn: coupon.endsOn,
  couponMaxUses: coupon.maxUses,
  couponMaxUsesPerCustomer: coupon.maxUsesPerCustomer,
  isActive: coupon.isActive,
});

async function getRestaurantToday() {
  const { timeZone } = await getRestaurantSettings();
  return getToday(timeZone);
}

const toDates = ({ startsOn, endsOn }: Pick<CreateCouponData, "startsOn" | "endsOn">) => ({
  startsOn: new Date(startsOn),
  endsOn: new Date(endsOn),
});

export async function getCoupons(): Promise<AdminCoupon[]> {
  const today = await getRestaurantToday();
  const rows = await prisma.coupon.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: couponSelect,
  });
  return rows.map((row) => toAdminCoupon(row, today));
}

export async function createCoupon(actor: AuditActor, data: CreateCouponData): Promise<AdminCoupon> {
  const today = await getRestaurantToday();
  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.coupon.create({ data: { ...data, ...toDates(data) }, select: couponSelect });
      const coupon = toAdminCoupon(row, today);
      await saveAuditEvent(tx, actor, {
        action: "CREATED",
        entity: "COUPON",
        id: coupon.id,
        name: coupon.code,
        changes: getChanges(null, getAuditValues(coupon)),
      });
      return coupon;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictError("COUPON_CODE_TAKEN", "A coupon with this code already exists");
    }
    throw error;
  }
}

// Orders keep what they got. Only new ones follow the change
export async function updateCoupon(
  actor: AuditActor,
  couponId: string,
  { expected, ...changes }: UpdateCouponData,
): Promise<AdminCoupon> {
  const today = await getRestaurantToday();
  return prisma.$transaction(
    async (tx) => {
      // The same lock as an order that uses it, so an order never sees half of a change
      await tx.$queryRaw`SELECT "id" FROM "Coupon" WHERE "id" = ${couponId} FOR UPDATE`;
      const row = await tx.coupon.findUnique({ where: { id: couponId }, select: couponSelect });
      if (!row) throw new ServiceError("not-found", "Coupon not found");
      const current = toAdminCoupon(row, today);
      if (current.version !== expected.version) {
        throw new ConflictError("COUPON_CHANGED", "The coupon was changed by someone else");
      }

      const updated = await tx.coupon.update({
        where: { id: couponId },
        data: "startsOn" in changes ? { ...changes, ...toDates(changes) } : changes,
        select: couponSelect,
      });
      const coupon = toAdminCoupon(updated, today);
      await saveAuditEvent(tx, actor, {
        action: "UPDATED",
        entity: "COUPON",
        id: couponId,
        name: coupon.code,
        changes: getChanges(getAuditValues(current), getAuditValues(coupon)),
      });
      return coupon;
    },
    { isolationLevel: "ReadCommitted" },
  );
}
