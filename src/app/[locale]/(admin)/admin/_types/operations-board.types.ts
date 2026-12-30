import type { ComponentProps, ReactNode } from "react";
import type { OrderActionName } from "@/features/admin-orders/_types/admin-order-actions.types";
import type { AdminOrderDetails } from "@/features/admin-orders/_types/admin-order-details.types";
import type { AdminOrderListItem } from "@/features/admin-orders/_types/admin-orders.types";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { Link } from "@/i18n/navigation";
import type { OrderDialogProps } from "../orders/[orderId]/_types/order-actions.types";
import type { RestaurantFormat } from "../orders/[orderId]/_types/order-details.types";
import type { BoardStatus } from "../_utils/operations-board.utils";

export type OperationsBoardProps = RestaurantFormat & {
  // From the session the server checked
  userId: string;
};

export type BoardTransition = {
  to: BoardStatus;
  action: Extract<OrderActionName, "accept" | "assign" | "reassign">;
};

// What the admin asked for by dropping a card. Nothing changes until they confirm
export type BoardDrop = BoardTransition & {
  orderId: string;
  from: OrderStatus;
};

export type BoardDndOptions = {
  orders: AdminOrderListItem[];
  isError: boolean;
  onOrderDrop: (drop: BoardDrop) => void;
};

export type BoardActionOptions = {
  // From the session the server checked
  userId: string;
  drop: BoardDrop;
  // The board's latest data, undefined when there is none
  orders: AdminOrderListItem[] | undefined;
};

// Everything that decides whether a dropped card can still be confirmed
export type DropState = Pick<BoardActionOptions, "drop" | "orders"> & {
  // The latest details of the order
  order: AdminOrderDetails | undefined;
  // What was seen when they were first checked, undefined until then
  reviewed: { attemptId?: string } | undefined;
  detailsError: Error | null;
  actionError: Error | null;
  // What was sent last
  request: OrderActionName | undefined;
  isPending: boolean;
  isSaved: boolean;
  // The order's real status isn't known
  isOutdated: boolean;
};

export type BoardActionDialogProps = BoardActionOptions & {
  // After the dialog has closed
  onClose: () => void;
};

export type AcceptOrderDialogProps = OrderDialogProps & {
  onConfirm: () => void;
};

export type BoardDndProps = RestaurantFormat &
  BoardDndOptions & {
    retry: ReactNode;
  };

export type OrdersColumnProps = RestaurantFormat & {
  status: BoardStatus;
  orders: AdminOrderListItem[];
  // The order being dragged, from any column
  dragged: AdminOrderListItem | undefined;
};

export type OrderCardProps = RestaurantFormat &
  Omit<ComponentProps<typeof Link>, "href" | "children"> & {
    order: AdminOrderListItem;
  };

export type DraggableOrderCardProps = RestaurantFormat & {
  order: AdminOrderListItem;
};

export type OrderDragOverlayProps = RestaurantFormat & {
  order: AdminOrderListItem | undefined;
};
