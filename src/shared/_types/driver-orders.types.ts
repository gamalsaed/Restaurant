import type { z } from "zod";
import type { DeliveryFailureReason, PaymentStatus } from "@/generated/prisma/enums";
import type {
  DriverAvailability,
  DriverOperationalState,
} from "@/features/admin-orders/_types/admin-order-drivers.types";
import type { Pagination } from "@/features/admin-orders/_types/admin-orders.types";
import type {
  deliveryFailureSchema,
  driverHistoryQuerySchema,
} from "../_schemas/driver-orders.schema";

// Dates are ISO strings, money is text like "120.00"

export type DriverAccount = {
  id: string;
  number: number;
  name: string;
  username: string | null;
  phone: string | null;
  isAvailable: boolean;
  availability: DriverAvailability;
  state: DriverOperationalState;
  // Send it back when changing the availability, so an old page can't undo a newer change
  availabilityVersion: string;
};

export type DriverAddress = {
  formattedAddress: string;
  latitude: number;
  longitude: number;
  buildingNumber: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  deliveryNotes: string | null;
  zoneName: string | null;
};

export type DriverOrderCard = {
  attemptId: string;
  orderNumber: number;
  assignedAt: string;
  customerName: string;
  customerPhone: string;
  address: Pick<
    DriverAddress,
    "formattedAddress" | "latitude" | "longitude" | "landmark" | "zoneName"
  > | null;
  total: string;
  paymentStatus: PaymentStatus;
  // "0.00" when it is paid already
  cashToCollect: string;
};

// The trip that hasn't ended. Nothing about its customers
export type DriverCurrentTrip = {
  id: string;
  status: "PREPARING" | "ON_THE_WAY";
  // Orders given in it. Withdrawn ones don't count
  orderCount: number;
  remaining: number;
  delivered: number;
  failed: number;
  // Both are null until it leaves
  dispatchedAt: string | null;
  remainingCash: string | null;
};

export type DriverOrders = {
  isAvailable: boolean;
  state: DriverOperationalState;
  trip: DriverCurrentTrip | null;
  // Only the ones on the way. Orders still waiting for departure are a count in trip
  orders: DriverOrderCard[];
  // Finished today, by the restaurant's clock
  today: { delivered: number; failed: number };
};

export type DriverOrderItem = {
  id: string;
  productNameAr: string;
  productNameEn: string | null;
  variantNameAr: string | null;
  variantNameEn: string | null;
  quantity: number;
  weightGrams: number | null;
  // quantityPerItem is for one of the item, like in the order
  extras: { id: string; nameAr: string; nameEn: string | null; quantityPerItem: number }[];
};

export type ActiveDelivery = Omit<DriverOrderCard, "address"> & {
  status: "ASSIGNED";
  address: DriverAddress | null;
  items: DriverOrderItem[];
};

// What is left after the delivery ends. Nothing about the customer
export type DeliveryReceipt = {
  attemptId: string;
  orderNumber: number;
  completedAt: string | null;
} & (
  | { status: "DELIVERED"; collected: string }
  | { status: "FAILED"; failureReason: DeliveryFailureReason | null; failureNote: string | null }
);

export type DriverOrderDetails = ActiveDelivery | DeliveryReceipt;

export type DeliveryFailureInput = z.output<typeof deliveryFailureSchema>;

export type DriverHistoryQuery = z.output<typeof driverHistoryQuerySchema>;

export type DriverHistoryItem = DeliveryReceipt & { customerName: string };

export type DriverHistoryPage = { data: DriverHistoryItem[]; pagination: Pagination };
