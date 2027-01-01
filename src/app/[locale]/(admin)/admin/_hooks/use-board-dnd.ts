import {
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useEffect, useRef, useState } from "react";
import type { AdminOrderListItem } from "@/features/admin-orders/_types/admin-orders.types";
import type { BoardDndOptions } from "../_types/operations-board.types";
import { getBoardDrop } from "../_utils/board-transitions.utils";

type Drag = {
  order: AdminOrderListItem;
  // What was on the screen when the card was picked up, so a refresh can't move things around
  orders: AdminOrderListItem[];
  isError: boolean;
  byPointer: boolean;
};

// Enter doesn't start a drag, it opens the order like on any link. Tab cancels, so
// moving away never counts as a drop
const keyboardCodes = {
  start: ["Space"],
  cancel: ["Escape", "Tab"],
  end: ["Space", "Enter"],
};

// One arrow press goes to the next column that takes the order, or back to the card's place.
// It goes by what is on the screen, so it works in both directions
const coordinateGetter: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  if (!event.code.startsWith("Arrow")) return;
  // Or the page scrolls
  event.preventDefault();
  const step = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
  const width = context.collisionRect?.width;
  if (!step || !width) return;

  const current = currentCoordinates.x + width / 2;
  const [next] = [
    ...context.droppableContainers.getEnabled().map(({ id }) => context.droppableRects.get(id)),
    context.activeNode?.getBoundingClientRect(),
  ]
    .flatMap((rect) => (rect ? [rect.left + rect.width / 2] : []))
    .filter((center) => (center - current) * step > 1)
    .sort((a, b) => (a - b) * step);

  return next === undefined ? undefined : { x: next - width / 2, y: currentCoordinates.y };
};

// A mouse or a finger can end a drag with a click on the card, for example after Escape.
// dnd-kit only hides that click from React, so the browser would still follow the link
function blockDragClick() {
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  // Only links, so buttons keep working
  window.addEventListener(
    "click",
    (event) => (event.target as Element).closest("a") && event.preventDefault(),
    options,
  );
  // The next press is a new click and has to work
  window.addEventListener("pointerdown", () => listeners.abort(), options);
  window.addEventListener("keydown", ({ key }) => key === "Enter" && listeners.abort(), options);
}

// dnd-kit reads scroll positions as if the page is left to right, so in Arabic it can't
// scroll the board to the last columns. This does it for both directions
function scrollAtEdges(board: HTMLElement) {
  const edge = 64;
  const speed = 12;
  const listeners = new AbortController();
  const { signal } = listeners;
  let x: number | undefined;

  window.addEventListener("mousemove", (event) => (x = event.clientX), { signal });
  window.addEventListener("touchmove", (event) => (x = event.touches[0]?.clientX), { signal });

  let frame = requestAnimationFrame(function scroll() {
    const { left, right } = board.getBoundingClientRect();
    if (x !== undefined && x < left + edge) board.scrollBy({ left: -speed });
    else if (x !== undefined && x > right - edge) board.scrollBy({ left: speed });
    frame = requestAnimationFrame(scroll);
  });

  return () => {
    listeners.abort();
    cancelAnimationFrame(frame);
  };
}

export function useBoardDnd({ orders, isError, canProcess, onOrderDrop }: BoardDndOptions) {
  const [drag, setDrag] = useState<Drag>();
  const boardRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(
    // A click that moves less than this still opens the order
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    // A swipe still scrolls, a card is picked up only when the finger rests on it
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter, keyboardCodes }),
  );

  const byPointer = drag?.byPointer;
  useEffect(() => {
    if (byPointer && boardRef.current) return scrollAtEdges(boardRef.current);
  }, [byPointer]);

  // The pointer decides, not how much of the card covers a column. A keyboard has no pointer
  const collisionDetection: CollisionDetection = (args) => {
    const point = args.pointerCoordinates;
    if (!point) return rectIntersection(args);
    // A column scrolled out of the board can be under the sidebar
    const box = boardRef.current?.getBoundingClientRect();
    if (!box || point.x < box.left || point.x > box.right) return [];
    return pointerWithin(args);
  };

  function onDragStart({ active, activatorEvent }: DragStartEvent) {
    const order = orders.find(({ id }) => id === active.id);
    if (!order) return;

    const byPointer = !(activatorEvent instanceof KeyboardEvent);
    if (byPointer) blockDragClick();
    setDrag({ order, orders, isError, byPointer });
  }

  function onDragEnd({ over }: DragEndEvent) {
    const drop = drag && getBoardDrop(drag.order, over?.id, canProcess);
    if (drop) onOrderDrop(drop);
    setDrag(undefined);
  }

  return {
    boardRef,
    dragged: drag?.order,
    visibleOrders: drag?.orders ?? orders,
    visibleError: drag ? drag.isError : isError,
    contextProps: {
      sensors,
      collisionDetection,
      onDragStart,
      onDragEnd,
      onDragCancel: () => setDrag(undefined),
      // Only the page, up and down. The card lists stay where they are, a drop is on the column
      autoScroll: { canScroll: (element: Element) => element === document.scrollingElement },
    },
  };
}
