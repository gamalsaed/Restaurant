import type { ReactNode } from "react";
import type { AdminOrderDetails } from "@/features/admin-orders/_types/admin-order-details.types";

export type RestaurantFormat = {
  // The restaurant's settings
  timeZone: string;
  // Like "EGP"
  currency: string;
};

export type OrderDetailsProps = RestaurantFormat & {
  userId: string;
  // Order.id from the URL, not checked yet
  orderId: string;
};

export type OrderSectionProps = RestaurantFormat & {
  order: AdminOrderDetails;
};

export type OrderDetailsHeaderProps = RestaurantFormat & {
  // undefined until it loads
  order: AdminOrderDetails | undefined;
  backHref: string;
};

export type OrderProblemProps = {
  // From the API. undefined when the network failed
  status: unknown;
  onRetry: () => void;
};

export type SectionProps = {
  title: string;
  children: ReactNode;
};

export type DetailRowProps = {
  label: ReactNode;
  children: ReactNode;
};

export type OrderLocationMapProps = {
  latitude: number;
  longitude: number;
  onError: () => void;
};
