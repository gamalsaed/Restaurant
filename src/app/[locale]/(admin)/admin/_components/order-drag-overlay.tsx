import { DragOverlay } from "@dnd-kit/core";
import type { OrderDragOverlayProps } from "../_types/operations-board.types";
import { OrderCard } from "./order-card";

// The card under the pointer. It's outside the columns, so their scrolling can't cut it
export function OrderDragOverlay({ order, ...settings }: OrderDragOverlayProps) {
  // The board only draws in the browser, after its orders load
  const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    // Always here, or the card couldn't slide back after the drop
    <DragOverlay dropAnimation={isStill ? null : undefined}>
      {order && (
        // A picture of the card. The real one is still in its column
        <div aria-hidden="true">
          <OrderCard
            {...settings}
            order={order}
            tabIndex={-1}
            className="cursor-grabbing border-sand shadow-floating transition-[rotate,box-shadow] duration-200 select-none motion-safe:rotate-2 starting:rotate-0 starting:shadow-none motion-reduce:transition-none"
          />
        </div>
      )}
    </DragOverlay>
  );
}
