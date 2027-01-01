import { type Announcements, DndContext, type UniqueIdentifier } from "@dnd-kit/core";
import { ClipboardList } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyMedia } from "@/components/ui/empty";
import { useBoardDnd } from "../_hooks/use-board-dnd";
import type { BoardDndProps } from "../_types/operations-board.types";
import { getBoardChange, getOrderTransition } from "../_utils/board-transitions.utils";
import { boardClassName, boardStatuses, groupByStatus } from "../_utils/operations-board.utils";
import { OrderDragOverlay } from "./order-drag-overlay";
import { OrdersColumn } from "./orders-column";

// Only here while there are orders to show. When they are taken away, after a 401 or a 403,
// this goes too, together with the copy a drag keeps
export function BoardDnd({
  orders,
  isError,
  canProcess,
  onOrderDrop,
  onGo,
  retry,
  ...settings
}: BoardDndProps) {
  const t = useTranslations("Admin.Board");
  const statusName = useTranslations("OrderStatus");
  const { boardRef, dragged, visibleOrders, visibleError, contextProps } = useBoardDnd({
    orders,
    isError,
    canProcess,
    onOrderDrop,
  });
  const columns = groupByStatus(visibleOrders);

  // What a screen reader hears while a card is dragged
  const describe = (id: UniqueIdentifier) => {
    const order = visibleOrders.find((order) => order.id === id);
    return {
      order,
      values: {
        number: String(order?.number ?? ""),
        column: order ? statusName(order.status) : "",
      },
    };
  };
  const findColumn = (id: UniqueIdentifier | undefined) =>
    boardStatuses.find((status) => status === id);
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("dnd.picked", describe(active.id).values),
    onDragOver: ({ active, over }) => {
      const { order } = describe(active.id);
      const column = findColumn(over?.id);
      const transition = order && getOrderTransition(order, canProcess);
      return column && transition
        ? t("dnd.over", { column: statusName(column), label: t(`dnd.drop.${transition.action}`) })
        : t("dnd.outside");
    },
    onDragEnd: ({ active, over }) => {
      const { order, values } = describe(active.id);
      const column = findColumn(over?.id);
      if (!column) return t("dnd.returned", values);
      // No window opens for an order that changed meanwhile, the message on the screen says why
      const picked = order && {
        orderId: order.id,
        from: order.status,
        attemptId: order.activeDelivery?.attemptId,
      };
      if (picked && getBoardChange(orders, picked)) return undefined;
      return t("dnd.dropped", { number: values.number, column: statusName(column) });
    },
    onDragCancel: ({ active }) => t("dnd.cancelled", describe(active.id).values),
  };

  return (
    <div className="flex flex-col gap-3">
      {/* A failed refresh keeps the cards we already have */}
      {visibleError && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <AlertDescription>{t("refreshError")}</AlertDescription>
          {retry}
        </Alert>
      )}
      <DndContext
        // The same ids in every render
        id="operations-board"
        {...contextProps}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: t("dnd.instructions") },
        }}
      >
        {columns.every((column) => column.orders.length === 0) ? (
          <Empty>
            <EmptyMedia variant="icon">
              <ClipboardList aria-hidden="true" />
            </EmptyMedia>
            <EmptyDescription>{t("empty")}</EmptyDescription>
          </Empty>
        ) : (
          <div ref={boardRef} className={boardClassName}>
            {columns.map((column) => (
              <OrdersColumn
                key={column.status}
                {...column}
                {...settings}
                dragged={dragged}
                canProcess={canProcess}
                onGo={onGo}
              />
            ))}
          </div>
        )}
        <OrderDragOverlay order={dragged} {...settings} />
      </DndContext>
    </div>
  );
}
