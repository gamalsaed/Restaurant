import type { AdminOrderListItem } from "@/features/admin-orders/_types/admin-orders.types";

// In the order the columns show. Cancelled and rejected orders have no column.
// Waiting orders start with the one that waited longest, finished ones with the latest
const columns = [
  { status: "PENDING", newestFirst: false },
  { status: "IN_PROGRESS", newestFirst: false },
  { status: "OUT_FOR_DELIVERY", newestFirst: false },
  { status: "DELIVERED", newestFirst: true },
  { status: "FAILED_DELIVERY", newestFirst: true },
] as const;

export type BoardStatus = (typeof columns)[number]["status"];

export const boardStatuses = columns.map(({ status }) => status);

// The skeleton uses them too, so nothing jumps when the orders arrive
export const boardClassName =
  "grid auto-cols-[minmax(13rem,1fr)] grid-flow-col gap-3.5 overflow-x-auto pb-1 board-scrollbar";
export const columnClassName =
  "flex h-[calc(100dvh-19rem)] min-h-112 min-w-0 flex-col rounded-xl border bg-muted p-3";

export const groupByStatus = (orders: AdminOrderListItem[]) =>
  columns.map(({ status, newestFirst }) => ({
    status,
    orders: orders
      .filter((order) => order.status === status)
      // ISO dates sort correctly as text
      .sort((a, b) => {
        const difference = a.createdAt.localeCompare(b.createdAt) || a.number - b.number;
        return newestFirst ? -difference : difference;
      }),
  }));
