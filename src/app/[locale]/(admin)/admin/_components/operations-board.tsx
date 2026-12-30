"use client";

import { CircleAlert, ClipboardList } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyMedia } from "@/components/ui/empty";
import { useBoardOrders } from "@/features/admin-orders/_hooks/use-admin-orders";
import type { OperationsBoardProps } from "../_types/operations-board.types";
import { boardClassName, groupByStatus } from "../_utils/operations-board.utils";
import { BoardSkeleton } from "./board-skeleton";
import { OrdersColumn } from "./orders-column";

export function OperationsBoard({ userId, ...settings }: OperationsBoardProps) {
  const t = useTranslations("Admin.Board");
  const { data: orders, isError, isFetching, refetch } = useBoardOrders(userId);

  const retry = (
    <Button variant="outline" loading={isFetching} onClick={() => refetch()}>
      {t("retry")}
    </Button>
  );

  if (!orders) {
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

  const columns = groupByStatus(orders);

  return (
    <div className="flex flex-col gap-3">
      {/* A failed refresh keeps the cards we already have */}
      {isError && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <AlertDescription>{t("refreshError")}</AlertDescription>
          {retry}
        </Alert>
      )}
      {columns.every((column) => column.orders.length === 0) ? (
        <Empty>
          <EmptyMedia variant="icon">
            <ClipboardList aria-hidden="true" />
          </EmptyMedia>
          <EmptyDescription>{t("empty")}</EmptyDescription>
        </Empty>
      ) : (
        <div className={boardClassName}>
          {columns.map((column) => (
            <OrdersColumn key={column.status} {...column} {...settings} />
          ))}
        </div>
      )}
    </div>
  );
}
