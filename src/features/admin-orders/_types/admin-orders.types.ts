import type { z } from "zod";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import type { adminOrdersQuerySchema } from "../_schemas/admin-orders.schema";

// Types only, so client components can import this file

export type AdminOrdersQuery = z.output<typeof adminOrdersQuerySchema>;

export type AdminOrderDriver = {
  id: string;
  number: number;
  name: string;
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
