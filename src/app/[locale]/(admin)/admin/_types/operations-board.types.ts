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
  // Only for showing the buttons and drags, the API checks again
  canProcess: boolean;
};

export type BoardTransition = {
  to: BoardStatus;
  action: Extract<OrderActionName, "accept" | "assign" | "reassign">;
};

// An order waiting in a trip moves only when the whole trip leaves
export type BoardTripTransition = {
  to: BoardStatus;
  action: "go";
};

type DroppedOrder = {
  orderId: string;
  from: OrderStatus;
  // The delivery it had when it was dropped, left out when it had none
  attemptId?: string;
};

// What the admin asked for by dropping a card. Nothing changes until they confirm
export type BoardDrop = DroppedOrder & BoardTransition;
export type BoardTripDrop = DroppedOrder & BoardTripTransition & { tripId: string };

export type BoardDndOptions = {
  orders: AdminOrderListItem[];
  isError: boolean;
  canProcess: boolean;
  onOrderDrop: (drop: BoardDrop | BoardTripDrop) => void;
};

export type BoardActionOptions = {
  // From the session the server checked
  userId: string;
  // A trip leaving has a confirmation of its own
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

export type BoardActionDialogProps = BoardActionOptions & RestaurantFormat & {
  // After the dialog has closed
  onClose: () => void;
};

export type AcceptOrderDialogProps = OrderDialogProps & {
  onConfirm: () => void;
};

// Opens the trip's confirmation, from the order's card
export type OnGo = (order: AdminOrderListItem, trigger: HTMLElement) => void;

export type BoardDndProps = RestaurantFormat &
  BoardDndOptions & {
    retry: ReactNode;
    onGo: OnGo;
  };

export type OrdersColumnProps = RestaurantFormat & {
  status: BoardStatus;
  orders: AdminOrderListItem[];
  // The order being dragged, from any column
  dragged: AdminOrderListItem | undefined;
  canProcess: boolean;
  onGo: OnGo;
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
