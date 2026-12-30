import type { AdminOrderListItem } from "@/features/admin-orders/_types/admin-orders.types";
import type { RestaurantFormat } from "../orders/[orderId]/_types/order-details.types";
import type { BoardStatus } from "../_utils/operations-board.utils";

export type OperationsBoardProps = RestaurantFormat & {
  // From the session the server checked
  userId: string;
};

export type OrdersColumnProps = RestaurantFormat & {
  status: BoardStatus;
  orders: AdminOrderListItem[];
};

export type OrderCardProps = RestaurantFormat & {
  order: AdminOrderListItem;
};
