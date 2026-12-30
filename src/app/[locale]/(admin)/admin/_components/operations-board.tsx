"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyMedia } from "@/components/ui/empty";
import { useBoardOrders } from "@/features/admin-orders/_hooks/use-admin-orders";
import type { BoardDrop, OperationsBoardProps } from "../_types/operations-board.types";
import { getBoardChange } from "../_utils/board-transitions.utils";
import { BoardActionDialog } from "./board-action-dialog";
import { BoardDnd } from "./board-dnd";
import { BoardSkeleton } from "./board-skeleton";

export function OperationsBoard({ userId, ...settings }: OperationsBoardProps) {
  const t = useTranslations("Admin.Board");
  const tActions = useTranslations("Admin.Orders.Details.Actions");
  const { data: orders, isError, isFetching, refetch } = useBoardOrders(userId);
  // The dropped card whose dialog is open
  const [drop, setDrop] = useState<BoardDrop>();

  // Next.js keeps this page in memory after leaving it. Coming back shouldn't show an old dialog
  useLayoutEffect(() => () => setDrop(undefined), []);

  function openDrop(next: BoardDrop) {
    // The card was held while the board kept refreshing, so look at the latest data
    const change = getBoardChange(orders, next);
    if (!change) return setDrop(next);
    toast.error(change === "left" ? t("actions.left") : tActions("problems.changed"));
  }

  const retry = (
    <Button variant="outline" loading={isFetching} onClick={() => refetch()}>
      {t("retry")}
    </Button>
  );

  function renderBoard() {
    if (orders) {
      return (
        <BoardDnd
          orders={orders}
          isError={isError}
          onOrderDrop={openDrop}
          retry={retry}
          {...settings}
        />
      );
    }
    if (!isError) return <BoardSkeleton />;
    return (
      <Empty role="alert">
        <EmptyMedia variant="icon">
          <CircleAlert aria-hidden="true" />
        </EmptyMedia>
        <EmptyDescription>{t("error")}</EmptyDescription>
        {retry}
      </Empty>
    );
  }

  return (
    <>
      {renderBoard()}
      {/* Outside the board, so it can still say why after the access is lost */}
      {drop && (
        <BoardActionDialog
          key={drop.orderId}
          userId={userId}
          drop={drop}
          orders={orders}
          onClose={() => setDrop(undefined)}
        />
      )}
    </>
  );
}
