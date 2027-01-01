import type { z } from "zod";
import type {
  DeliveryTripStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/generated/prisma/enums";
import type { adminOrdersQuerySchema } from "../_schemas/admin-orders.schema";

// Types only, so client components can import this file

export type AdminOrdersQuery = z.output<typeof adminOrdersQuerySchema>;

export type AdminOrderDriver = {
  id: string;
  number: number;
  name: string;
};

// The delivery a driver has right now
export type AdminOrderActiveDelivery = {
  attemptId: string;
  // Null on deliveries from before trips, which left as soon as they were assigned
  tripId: string | null;
  // PREPARING means the order still waits for the driver to leave
  tripStatus: DeliveryTripStatus | null;
};

export type AdminOrderListItem = {
  id: string;
  number: number;
  customerName: string;
  customerPhone: string;
  // Text like "164.00", so no money is lost to rounding
  total: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  deliveryAddress: string | null;
  driver: AdminOrderDriver | null;
  // Null when nobody has the order now, even if a driver is still shown from before
  activeDelivery: AdminOrderActiveDelivery | null;
  // The latest assignment was taken back
  isAssignmentWithdrawn: boolean;
  status: OrderStatus;
  // ISO date in UTC
  createdAt: string;
};

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type AdminOrdersPage = {
  data: AdminOrderListItem[];
  pagination: Pagination;
};

export type AdminOrdersResponse = AdminOrdersPage & { success: true };

export type AdminOrdersErrorResponse = {
  error: string;
  // Only with a 400: what is wrong with each query parameter
  fields?: Partial<Record<keyof AdminOrdersQuery, string[]>>;
};

export type DeliveryOptionsResponse = {
  success: true;
  data: AdminOrderDriver[];
};
