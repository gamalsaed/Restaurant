import type {
  Order as PrismaOrder,
  OrderItem as PrismaOrderItem,
  OrderItemExtra,
} from "@/generated/prisma/client";

// Fields come from Prisma, so a schema change shows up here as a type error
export type OrderItem = Pick<
  PrismaOrderItem,
  | "id"
  | "productNameAr"
  | "productNameEn"
  | "variantId"
  | "variantNameAr"
  | "variantNameEn"
  | "weightGrams"
  | "customerNotes"
  | "quantity"
> & {
  // The cart needs the slugs to order the same thing again
  productSlug: string;
  extras: (Pick<OrderItemExtra, "nameAr" | "nameEn"> & { slug: string })[];
  // Prisma returns a Decimal, which can't be passed to client components
  lineTotal: number;
};

export type Order = Pick<
  PrismaOrder,
  "number" | "status" | "paymentMethod" | "createdAt"
> & {
  address: string;
  items: OrderItem[];
  deliveryFee: number;
  total: number;
};

export type OrderDetailsProps = {
  number: string;
};

export type OrderAgainButtonProps = {
  items: OrderItem[];
  className?: string;
};
