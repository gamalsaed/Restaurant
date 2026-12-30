import { useDraggable } from "@dnd-kit/core";
import { cn } from "cn";
import type { DraggableOrderCardProps } from "../_types/operations-board.types";
import { OrderCard } from "./order-card";

export function DraggableOrderCard({ order, ...settings }: DraggableOrderCardProps) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: order.id });

  return (
    <OrderCard
      {...settings}
      {...listeners}
      ref={setNodeRef}
      order={order}
      // It stays a link for screen readers, only the drag instructions are added
      aria-describedby={attributes["aria-describedby"]}
      className={cn(
        "cursor-grab touch-manipulation transition-[border-color,box-shadow,opacity] select-none [-webkit-touch-callout:none] hover:shadow-md motion-reduce:transition-none",
        // What stays behind shows where the card came from, at the same size
        isDragging && "border-dashed border-sand opacity-40 hover:shadow-none",
      )}
    />
  );
}
