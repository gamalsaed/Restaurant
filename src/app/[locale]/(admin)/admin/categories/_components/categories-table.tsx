"use client";

import { useMemo, useState } from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { cn } from "cn";
import { GripVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import type { DataTableFeatures } from "@/shared/_types/data-table.types";
import { DataTable } from "@/shared/components/data-table/data-table";
import { useCategories, useReorderCategories } from "../_hooks/use-categories";
import { useDragOrder } from "../_hooks/use-drag-order";
import { CategoryDialog } from "./category-dialog";
import { CategoryStatusButton } from "./category-status-button";

const column = createColumnHelper<DataTableFeatures, AdminCategory>();
// The held row looks lifted, and the place it will drop into is the tinted gap behind the others
const dragClassName = cn(
  "[&_tbody_tr]:cursor-grab [&_tbody_tr]:select-none [&_tbody_tr]:scroll-mt-20 [&_tbody_tr]:scroll-mb-4",
  "[&_tbody:has([data-dragging])]:bg-muted [&_tbody:has([data-dragging])_tr]:bg-card [&_tbody:has([data-dragging])_tr]:cursor-grabbing",
  "[&_tr[data-dragging]]:relative [&_tr[data-dragging]]:z-10 [&_tr[data-dragging]]:outline-2 [&_tr[data-dragging]]:-outline-offset-2 [&_tr[data-dragging]]:outline-primary [&_tr[data-dragging]]:drop-shadow-lg",
);
// Narrow on phones, so the button of each row is seen without scrolling
const nameClassName = "w-1/5 min-w-24 sm:min-w-32 py-2 whitespace-normal wrap-anywhere";

export function CategoriesTable({ userId }: { userId: string }) {
  const t = useTranslations("Admin.Categories.Table");
  const categories = useCategories(userId);
  const { mutate: reorder } = useReorderCategories(userId);
  const [announcement, setAnnouncement] = useState("");

  const saved = categories.data?.data;
  const { draggedIds, handlers } = useDragOrder(saved?.map(({ id }) => id) ?? [], (ids, id) => {
    const name = saved?.find((category) => category.id === id)?.nameAr ?? "";
    setAnnouncement(t("moved", { name, place: ids.indexOf(id) + 1, total: ids.length }));
    reorder(
      { ids, expectedIds: saved?.map((category) => category.id) ?? [] },
      { onError: ({ cause }) => toast.error(t(cause === 409 ? "orderConflict" : "orderError")) },
    );
  });
  // While a row is held only the numbers change, the hook slides the rows
  const shown = useMemo(
    () =>
      draggedIds
        ? saved?.map((category) => ({ ...category, displayOrder: draggedIds.indexOf(category.id) + 1 }))
        : saved,
    [saved, draggedIds],
  );

  // A copy from the moment it was opened, so a refresh of the list can't hide someone else's change
  const [opened, setOpened] = useState<AdminCategory>();
  const [isOpen, setIsOpen] = useState(false);

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("displayOrder", {
          header: t("displayOrder"),
          meta: { className: "sm:w-20 max-sm:pe-0 max-sm:first:ps-2" },
          cell: ({ getValue, row: { original: category } }) => (
            <Button
              variant="ghost"
              // touch-none, or a finger scrolls the page instead of moving the row
              className="min-w-0 cursor-grab touch-none gap-1 px-1 text-xs sm:gap-1.5 sm:px-2 select-none active:cursor-grabbing"
              data-drag-id={category.id}
              aria-label={t("moveCategory", { name: category.nameAr, place: getValue() })}
            >
              <GripVertical aria-hidden="true" className="text-muted-foreground" />
              {getValue()}
            </Button>
          ),
        }),
        column.accessor("nameAr", {
          header: t("nameAr"),
          meta: { className: nameClassName },
          cell: ({ getValue, row }) => (
            <>
              {/* The space follows the page's direction, not the name's */}
              <span className="me-2">
                <bdi>{getValue()}</bdi>
              </span>
              {!row.original.isActive && <Badge variant="neutral">{t("inactive")}</Badge>}
            </>
          ),
        }),
        column.accessor("nameEn", {
          header: t("nameEn"),
          meta: { className: nameClassName },
          cell: ({ getValue }) => <bdi>{getValue() ?? "—"}</bdi>,
        }),
        column.display({
          id: "actions",
          header: t("actions"),
          cell: ({ row: { original: category } }) => (
            // Under each other on phones, so the names keep their space
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                className="min-w-0 px-3 text-xs lg:h-9"
                aria-haspopup="dialog"
                aria-label={t("viewCategory", { name: category.nameAr })}
                onClick={() => {
                  setOpened(category);
                  setIsOpen(true);
                }}
              >
                {t("view")}
              </Button>
              <CategoryStatusButton userId={userId} category={category} />
            </div>
          ),
        }),
      ]),
    [t, userId],
  );

  return (
    <>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <div {...handlers} className={dragClassName}>
        <DataTable
          label={t("label")}
          data={shown}
          columns={columns}
          getRowId={(category) => category.id}
          // Not isLoading, that one is false while the computer is offline
          isLoading={categories.isPending}
          isFetching={categories.isFetching}
          skeletonRows={6}
          isError={categories.isError}
          errorMessage={t("error")}
          onRetry={categories.refetch}
          emptyMessage={t("empty")}
        />
      </div>
      {/* Outside the rows, so the typed text stays if the list loses its row */}
      <CategoryDialog category={opened} open={isOpen} onOpenChange={setIsOpen} />
    </>
  );
}
