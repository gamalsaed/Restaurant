import {
  type Announcements,
  closestCenter,
  DndContext,
  DragOverlay,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useDndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { cn } from "cn";
import { GripVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ExtrasOrderProps } from "../_types/products.types";
import { moveItem } from "../_utils/products.utils";

// One arrow press goes to the next row, up or down
const coordinateGetter: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  if (!event.code.startsWith("Arrow")) return;
  // Or the page scrolls
  event.preventDefault();
  const step = event.code === "ArrowDown" ? 1 : event.code === "ArrowUp" ? -1 : 0;
  const height = context.collisionRect?.height;
  if (!step || !height) return;

  const current = currentCoordinates.y + height / 2;
  const [next] = [...context.droppableRects.values()]
    .map((rect) => rect.top + rect.height / 2)
    .filter((center) => (center - current) * step > 1)
    .sort((a, b) => (a - b) * step);
  return next === undefined ? undefined : { x: currentCoordinates.x, y: next - height / 2 };
};

// The order customers see the chosen add-ons in. It moves like the cards of the operations board
export function ProductExtrasOrder({ title, items, onChange }: ExtrasOrderProps) {
  const t = useTranslations("Admin.Products.Extras");
  const id = useId();
  const [drag, setDrag] = useState<{ id: UniqueIdentifier; isStill: boolean }>();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // Only the handle is touched here, so the rest of the row still scrolls the page
    useSensor(TouchSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter }),
  );

  const findIndex = (id?: UniqueIdentifier) => items.findIndex((item) => item.id === id);
  const describe = (id: UniqueIdentifier, over = id) => ({
    name: items[findIndex(id)]?.name ?? "",
    position: findIndex(over) + 1,
    total: items.length,
  });
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("dnd.picked", describe(active.id)),
    onDragOver: ({ active, over }) => t("dnd.over", describe(active.id, over?.id)),
    onDragEnd: ({ active, over }) => t("dnd.dropped", describe(active.id, over?.id)),
    onDragCancel: ({ active }) => t("dnd.cancelled", describe(active.id)),
  };
  const dragged = items[findIndex(drag?.id)];

  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-bold">{title ?? t("order")}</h4>
      <p className="text-xs text-muted-foreground">{t("orderHint")}</p>
      <DndContext
        // The same ids in every render
        id={id}
        sensors={sensors}
        collisionDetection={closestCenter}
        // Rows only go up and down
        modifiers={[({ transform }) => ({ ...transform, x: 0 })]}
        accessibility={{ announcements, screenReaderInstructions: { draggable: t("dnd.instructions") } }}
        onDragStart={({ active }) =>
          setDrag({ id: active.id, isStill: window.matchMedia("(prefers-reduced-motion: reduce)").matches })
        }
        onDragEnd={({ active, over }) => {
          setDrag(undefined);
          const [from, to] = [findIndex(active.id), findIndex(over?.id)];
          if (to >= 0 && from !== to) onChange(moveItem(items, from, to).map((item) => item.id));
        }}
        onDragCancel={() => setDrag(undefined)}
      >
        <ol className="flex flex-col gap-2">
          {items.map((item, index) => (
            <OrderRow key={item.id} {...item} index={index} findIndex={findIndex} />
          ))}
        </ol>
        {/* Always here, or the row couldn't slide back after the drop */}
        <DragOverlay dropAnimation={drag?.isStill ? null : undefined}>
          {dragged && (
            // A picture of the row. The real one is still in the list
            <div
              aria-hidden="true"
              className="flex min-h-11 cursor-grabbing items-center gap-2 rounded-lg border border-sand bg-card pe-3 text-sm shadow-floating transition-[rotate,box-shadow] duration-200 select-none motion-safe:rotate-2 starting:rotate-0 starting:shadow-none motion-reduce:transition-none"
            >
              <span className="flex size-11 items-center justify-center">
                <GripVertical className="size-4" />
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">{dragged.name}</span>
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function OrderRow({ id, name, index, findIndex }: ExtrasOrderProps["items"][number] & { index: number; findIndex: (id?: UniqueIdentifier) => number }) {
  const t = useTranslations("Admin.Products.Extras");
  const { active, over, droppableRects } = useDndContext();
  const drop = useDroppable({ id });
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({ id });

  // The rows make room while one is held. Nothing really moves until the drop
  function getOffset() {
    const [from, to] = [findIndex(active?.id), findIndex(over?.id)];
    const [held, target] = [active && droppableRects.get(active.id), over && droppableRects.get(over.id)];
    if (from < 0 || to < 0 || !held || !target) return 0;
    if (isDragging) return from < to ? target.bottom - held.bottom : target.top - held.top;
    // The gap between the rows is 8px
    if (index > from && index <= to) return -held.height - 8;
    return index >= to && index < from ? held.height + 8 : 0;
  }

  return (
    <li
      ref={(node) => {
        drop.setNodeRef(node);
        setNodeRef(node);
      }}
      style={{ transform: active ? `translateY(${getOffset()}px)` : undefined }}
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-lg border bg-card pe-3 text-sm",
        active && "transition-transform duration-200 motion-reduce:transition-none",
        // What stays behind shows where the row will land
        isDragging && "border-dashed border-sand opacity-40",
      )}
    >
      <Button
        ref={setActivatorNodeRef}
        type="button"
        variant="ghost"
        size="icon"
        // Without touch-none a finger would scroll the page instead
        className="cursor-grab touch-none text-muted-foreground"
        aria-label={t("move", { name })}
        aria-describedby={attributes["aria-describedby"]}
        {...listeners}
      >
        <GripVertical aria-hidden="true" />
      </Button>
      <span className="min-w-0 flex-1 wrap-anywhere">
        {index + 1}. {name}
      </span>
    </li>
  );
}
