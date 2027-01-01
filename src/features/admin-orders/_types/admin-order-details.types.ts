import type {
  DeliveryAttemptStatus,
  DeliveryFailureReason,
  FailureResolution,
  OrderAction,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/generated/prisma/enums";
import type { DeliveryTripSummary } from "./admin-delivery-trips.types";
import type { AdminOrderDriver } from "./admin-orders.types";

// Types only, so client components can import this file.
// Money is text like "164.00" and dates are ISO in UTC

// An admin or a driver, with the name the account has today
export type AdminOrderActor = {
  id: string;
  name: string;
};

export type AdminOrderDetailsDriver = AdminOrderDriver & {
  phone: string | null;
};

export type AdminOrderAddress = {
  formattedAddress: string;
  // Up to 6 decimals, the same as the database
  latitude: number;
  longitude: number;
  buildingNumber: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  // For the driver. The kitchen's notes are in each item's customerNotes
  deliveryNotes: string | null;
  zoneName: string | null;
};

export type AdminOrderItemExtra = {
  id: string;
  nameAr: string;
  nameEn: string | null;
  quantityPerItem: number;
  unitPrice: string;
};

export type AdminOrderItem = {
  id: string;
  productNameAr: string;
  productNameEn: string | null;
  categoryNameAr: string;
  variantNameAr: string | null;
  variantNameEn: string | null;
  quantity: number;
  // Only for products sold by weight, then unitPrice is for 1 kg
  weightGrams: number | null;
  // Without the extras
  unitPrice: string;
  // Already has the extras and the quantity in it
  lineTotal: string;
  customerNotes: string | null;
  extras: AdminOrderItemExtra[];
};

export type AdminOrderDeliveryAttempt = {
  id: string;
  attemptNumber: number;
  status: DeliveryAttemptStatus;
  driver: AdminOrderDetailsDriver;
  assignedAt: string;
  assignedBy: AdminOrderActor;
  completedAt: string | null;
  failureReason: DeliveryFailureReason | null;
  failureNote: string | null;
  // null on a failed attempt means nobody has dealt with it yet
  resolution: FailureResolution | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  resolvedBy: AdminOrderActor | null;
};

export type AdminOrderEvent = {
  id: string;
  action: OrderAction;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  reason: string | null;
  createdAt: string;
  // Who did it, which isn't always the driver
  actor: AdminOrderActor | null;
};

export type AdminOrderDetails = {
  id: string;
  number: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  deliveredAt: string | null;
  source: import("@/generated/prisma/enums").OrderSource;
  operator: { name: string } | null;
  customer: { guest: boolean; name: string; phone: string };
  deliveryAddress: AdminOrderAddress | null;
  items: AdminOrderItem[];
  // The food before the coupon
  subtotal: string;
  couponCode: string | null;
  // "0.00" without a coupon
  discount: string;
  deliveryFee: string;
  total: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  // The same driver the orders list shows. They have the order now only when attemptStatus is ASSIGNED
  driver: (AdminOrderDetailsDriver & { attemptStatus: DeliveryAttemptStatus }) | null;
  // Oldest first
  deliveryAttempts: AdminOrderDeliveryAttempt[];
  // The attempt a driver has now, null when nobody does
  activeDelivery: {
    attemptId: string;
    driverId: string;
    // null for a delivery made without a trip
    trip: DeliveryTripSummary | null;
  } | null;
  events: AdminOrderEvent[];
};

export type AdminOrderDetailsResponse = {
  success: true;
  data: AdminOrderDetails;
};
