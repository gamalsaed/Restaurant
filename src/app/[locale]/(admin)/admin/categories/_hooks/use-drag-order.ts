import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

function moveTo(ids: string[], id: string, index: number) {
  const others = ids.filter((other) => other !== id);
  return [...others.slice(0, index), id, ...others.slice(index)];
}

const handleSelector = "[data-drag-id]";
const slideTime = 180;

// Moves table rows that have a handle with data-drag-id: mouse, finger, or the up and down arrows.
// Put the handlers on an element around the table
export function useDragOrder(ids: string[], onMove: (ids: string[], id: string) => void) {
  // The order while a row is held, undefined otherwise. The rows themselves only slide,
  // they change places in the page after the drop
  const [draggedIds, setDraggedIds] = useState<string[]>();
  const stopDrag = useRef<() => void>(undefined);

  // The rows are in their new places now, so the slide can go. Also when the list changes during a drag
  const idsKey = ids.join();
  useLayoutEffect(() => stopDrag.current?.(), [idsKey]);
  // Leaving the page in the middle of a drag
  useEffect(() => () => stopDrag.current?.(), []);

  function onPointerDown({ target, button, pointerId, pointerType, clientY }: PointerEvent) {
    const pressed = target as Element;
    const row = pressed.closest<HTMLElement>("tbody tr");
    const id = row?.querySelector<HTMLElement>(handleSelector)?.dataset.dragId;
    if (!row || !id || button !== 0 || stopDrag.current) return;
    // The mouse can take the row from anywhere. A finger needs the handle, or it couldn't scroll
    if (!pressed.closest(handleSelector) && (pointerType !== "mouse" || pressed.closest("button"))) return;

    const body = row.parentElement!;
    const rows = [...body.children].filter(
      (child): child is HTMLElement => child.querySelector(handleSelector) !== null,
    );
    // Measured from the table, so scrolling the page doesn't matter
    const fromTable = (y: number) => y - body.getBoundingClientRect().top;
    const boxes = rows.map((other) => {
      const { top, height } = other.getBoundingClientRect();
      return { top: fromTable(top), height, middle: fromTable(top) + height / 2 };
    });
    const start = rows.indexOf(row);
    const { top, height, middle } = boxes[start];
    const last = boxes[boxes.length - 1];
    const startY = fromTable(clientY);
    const slide = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "none"
      : `transform ${slideTime}ms ease`;

    let pointerY = clientY;
    let index = start;
    let dropTimer: number | undefined;
    const listeners = new AbortController();

    row.dataset.dragging = "";
    for (const other of rows) other.style.transition = other === row ? "none" : slide;

    const stop = () => {
      listeners.abort();
      clearTimeout(dropTimer);
      delete row.dataset.dragging;
      for (const other of rows) {
        other.style.transform = "";
        other.style.transition = "";
      }
      stopDrag.current = undefined;
      setDraggedIds(undefined);
    };
    stopDrag.current = stop;

    const follow = () => {
      // The row stays inside the table
      const offset = Math.min(
        Math.max(fromTable(pointerY) - startY, boxes[0].top - top),
        last.top + last.height - top - height,
      );
      row.style.transform = `translateY(${offset}px)`;

      // It passes a row once its edge is over that row's middle
      const next = boxes.filter((box, place) =>
        place < start
          ? box.middle < middle + offset - height / 2
          : place > start && box.middle < middle + offset + height / 2,
      ).length;
      if (next === index) return;

      index = next;
      rows.forEach((other, place) => {
        if (other === row) return;
        const makesRoom = place > start && place <= index ? -height : place < start && place >= index ? height : 0;
        other.style.transform = makesRoom ? `translateY(${makesRoom}px)` : "";
      });
      setDraggedIds(moveTo(ids, id, index));
    };

    const drop = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      listeners.abort();
      // Slide into the empty place first, then save
      const place = index > start ? boxes[index].top + boxes[index].height - height : boxes[index].top;
      row.style.transition = slide;
      row.style.transform = `translateY(${place - top}px)`;
      dropTimer = window.setTimeout(
        () => {
          if (index === start) stop();
          else onMove(moveTo(ids, id, index), id);
        },
        slide === "none" ? 0 : slideTime,
      );
    };

    const { signal } = listeners;
    window.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerId !== pointerId) return;
        pointerY = event.clientY;
        follow();
        // At the edge of the screen the page follows, for a long list
        row.scrollIntoView({ block: "nearest" });
      },
      { signal },
    );
    window.addEventListener("scroll", follow, { signal, capture: true });
    window.addEventListener("pointerup", drop, { signal });
    window.addEventListener("pointercancel", stop, { signal });
    window.addEventListener("keydown", ({ key }) => key === "Escape" && stop(), { signal });
  }

  function onKeyDown(event: KeyboardEvent) {
    const id = (event.target as Element).closest<HTMLElement>(handleSelector)?.dataset.dragId;
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!id || !step || stopDrag.current) return;

    // Or the page scrolls
    event.preventDefault();
    const index = ids.indexOf(id) + step;
    if (index >= 0 && index < ids.length) onMove(moveTo(ids, id, index), id);
  }

  return { draggedIds, handlers: { onPointerDown, onKeyDown } };
}
