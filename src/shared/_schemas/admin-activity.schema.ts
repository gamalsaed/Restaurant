import { z } from "zod";
import { AuditAction, AuditEntity } from "@/generated/prisma/enums";

// Everything the history may say about a change, and how to write its value.
// "hidden" is only "it changed": private details and long texts are never saved with it
export const activityFields = {
  name: "text",
  nameEn: "text",
  category: "text",
  comboItems: "text",
  missingItems: "text",
  price: "money",
  priceVerified: "yesNo",
  discountPercent: "percent",
  discountStartsAt: "date",
  discountEndsAt: "date",
  productStatus: "productStatus",
  orderStatus: "orderStatus",
  isAvailable: "yesNo",
  isFeatured: "yesNo",
  isActive: "yesNo",
  linkedProducts: "number",
  boundary: "hidden",
  automaticHours: "yesNo",
  isOpen: "yesNo",
  openingTime: "text",
  closingTime: "text",
  minimumOrderAmount: "money",
  pricePerKm: "money",
  minimumDeliveryFee: "money",
  couponPercent: "percent",
  couponAmount: "money",
  couponMaxDiscount: "money",
  // Whole days, "2026-06-24". As a moment they could show as the day before
  couponStartsOn: "text",
  couponEndsOn: "text",
  couponMaxUses: "number",
  couponMaxUsesPerCustomer: "number",
  notifyNewOrders: "yesNo",
  notifyDeliveryOutcome: "yesNo",
  role: "role",
  account: "account",
  kind: "hidden",
  choices: "hidden",
  description: "hidden",
  image: "hidden",
  extras: "hidden",
  displayOrder: "hidden",
  profileName: "hidden",
  phoneNumber: "hidden",
  contactEmail: "hidden",
  address: "hidden",
  location: "hidden",
  homeHero: "hidden",
  homeBanners: "hidden",
  homeSections: "hidden",
} as const;

export type ActivityField = keyof typeof activityFields;

const valueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]).default(null);

export const activityChangeSchema = z.object({
  field: z.enum(Object.keys(activityFields) as ActivityField[]),
  // The choice of the product it was about
  item: z.object({ nameAr: z.string(), nameEn: z.string().nullable() }).optional(),
  from: valueSchema,
  to: valueSchema,
});

export const activityEntities = [...Object.values(AuditEntity), "ORDER"] as const;

export const activityActions = [
  // Any save that changed one of these, whatever else it changed
  "PRICE_CHANGED",
  "DISCOUNT_CHANGED",
  ...Object.values(AuditAction),
  "ORDER_ACCEPTED",
  "ORDER_REJECTED",
  "ORDER_CANCELLED",
  "ORDER_ASSIGNED",
  "ORDER_DISPATCHED",
  "ORDER_DRIVER_CHANGED",
  "ORDER_DELIVERED",
  "ORDER_DELIVERY_FAILED",
  "ORDER_REASSIGNED",
  "ORDER_FAILURE_CLOSED",
  "COMBO_STOPPED",
  "COMBO_PARTLY_RECOVERED",
  "COMBO_READY",
  "COMBO_REACTIVATED",
  "COMBO_KEPT_OFF",
] as const;

// The time and the key of the last one the client has
const cursorSchema = z
  .string()
  .max(100)
  .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z_(audit|combo|order):[\w-]+$/)
  .refine((value) => !Number.isNaN(Date.parse(value.slice(0, 24))));

// Days at the restaurant, both included
const daySchema = z.iso.date().refine((value) => value >= "2000-01-01");

export const activityFilterSchemas = {
  staffId: z.string().min(1).max(100).regex(/^[\w-]+$/),
  from: daySchema,
  to: daySchema,
  action: z.enum(activityActions),
  entity: z.enum(activityEntities),
};

export const activityQuerySchema = z
  .strictObject({
    staffId: activityFilterSchemas.staffId.optional(),
    from: daySchema.optional(),
    to: daySchema.optional(),
    action: activityFilterSchemas.action.optional(),
    entity: activityFilterSchemas.entity.optional(),
    cursor: cursorSchema.optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, "The dates are the wrong way around");
