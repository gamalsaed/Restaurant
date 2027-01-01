"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyMedia } from "@/components/ui/empty";
import { useBoardOrders } from "@/features/admin-orders/_hooks/use-admin-orders";
import { TripActionDialog } from "../orders/[orderId]/_components/trip-action-dialog";
import { useTripDialog } from "../orders/[orderId]/_hooks/use-trip-dialog";
import type {
  BoardDrop,
  BoardTripDrop,
  OnGo,
  OperationsBoardProps,
} from "../_types/operations-board.types";
import { getBoardChange, getWaitingTripId } from "../_utils/board-transitions.utils";
import { BoardActionDialog } from "./board-action-dialog";
import { BoardDnd } from "./board-dnd";
import { BoardSkeleton } from "./board-skeleton";

export function OperationsBoard({ userId, canProcess, ...settings }: OperationsBoardProps) {
  const t = useTranslations("Admin.Board");
  const tActions = useTranslations("Admin.Orders.Details.Actions");
  const { data: orders, isError, isFetching, refetch } = useBoardOrders(userId);
  // The dropped card whose dialog is open
  const [drop, setDrop] = useState<BoardDrop>();
  // The same confirmation the order's page uses, for a trip that is about to leave
  const { dialog, open, setFallback } = useTripDialog();

  // Next.js keeps this page in memory after leaving it. Coming back shouldn't show an old dialog
  useLayoutEffect(() => () => setDrop(undefined), []);

  const openGo: OnGo = (order, trigger) => {
    const tripId = getWaitingTripId(order);
    if (tripId) open({ type: "go", tripId, attemptId: order.activeDelivery?.attemptId }, trigger);
  };

  function openDrop(next: BoardDrop | BoardTripDrop) {
    // The card was held while the board kept refreshing, so look at the latest data
    const change = getBoardChange(orders, next);
    if (change) {
      toast.error(change === "left" ? t("actions.left") : tActions("problems.changed"));
      return;
    }
    if (next.action !== "go") return setDrop(next);
    const card = document.querySelector<HTMLElement>(
      `[data-order-id="${CSS.escape(next.orderId)}"]`,
    );
    open({ type: "go", tripId: next.tripId, attemptId: next.attemptId }, card ?? document.body);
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
          canProcess={canProcess}
          onOrderDrop={openDrop}
          onGo={openGo}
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
      {/* The focus lands here when the button or card that opened a dialog has moved */}
      <div ref={setFallback} tabIndex={-1} className="outline-none">
        {renderBoard()}
      </div>
      {/* Outside the board, so it can still say why after the access is lost */}
      {drop && (
        <BoardActionDialog
          key={drop.orderId}
          userId={userId}
          drop={drop}
          orders={orders}
          onClose={() => setDrop(undefined)}
          {...settings}
        />
      )}
      <TripActionDialog userId={userId} dialog={dialog} {...settings} />
    </>
  );
}
