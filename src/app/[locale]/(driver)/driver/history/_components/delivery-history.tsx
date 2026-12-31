"use client";

import { Check, CircleAlert, Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTablePagination } from "@/shared/components/data-table/data-table-pagination";
import { DriverProblem } from "../../../_components/driver-problem";
import { useDriverFormat } from "../../../_hooks/use-driver-format";
import { useDriverHistory } from "../../../_hooks/use-driver-queries";
import type { DriverPageProps } from "../../../_types/driver.types";
import { HistoryCard } from "./history-card";

const outcomes = ["delivered", "failed"] as const;
const icons = { delivered: Check, failed: CircleAlert };
const pageSize = 10;

export function DeliveryHistory({ userId, ...settings }: DriverPageProps) {
  const t = useTranslations("Driver.history");
  const [{ outcome, page }, setQuery] = useQueryStates({
    outcome: parseAsStringLiteral(outcomes).withDefault("delivered"),
    page: parseAsInteger.withDefault(1),
  });

  return (
    <Tabs value={outcome} onValueChange={(value) => setQuery({ outcome: value, page: null })}>
      <TabsList className="grid w-full grid-cols-2">
        {outcomes.map((value) => {
          const Icon = icons[value];
          return (
            <TabsTrigger key={value} value={value}>
              <Icon aria-hidden="true" />
              {t(value)}
            </TabsTrigger>
          );
        })}
      </TabsList>
      <TabsContent value={outcome} className="flex flex-col gap-4 pt-3">
        <HistoryList
          {...settings}
          userId={userId}
          outcome={outcome}
          page={Math.max(1, page)}
          onPageChange={(next) => setQuery({ page: next })}
        />
      </TabsContent>
    </Tabs>
  );
}

type HistoryListProps = DriverPageProps & {
  outcome: (typeof outcomes)[number];
  page: number;
  onPageChange: (page: number) => void;
};

function HistoryList({ userId, outcome, page, onPageChange, ...settings }: HistoryListProps) {
  const t = useTranslations("Driver.history");
  const format = useDriverFormat(settings);
  const { data, error, refetch } = useDriverHistory(userId, { outcome, page, limit: pageSize });

  if (!data) {
    return error ? (
      <DriverProblem error={error} onRetry={() => refetch()} />
    ) : (
      <Skeleton className="h-80 w-full" />
    );
  }

  if (data.pagination.total === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Clock aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle className="text-xl leading-8">{t(`empty.${outcome}`)}</EmptyTitle>
          <EmptyDescription>{t("empty.description")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  // Newest first already, so the days stay in order
  const days = new Map<string, typeof data.data>();
  for (const item of data.data) {
    const day = item.completedAt ? format.day(item.completedAt) : t("noDate");
    days.set(day, [...(days.get(day) ?? []), item]);
  }

  return (
    <>
      {[...days].map(([day, items]) => (
        <section key={day} className="flex flex-col gap-2.5">
          <h2 className="text-sm font-bold text-muted-foreground">{day}</h2>
          <ul className="flex flex-col gap-2.5">
            {items.map((item) => (
              <li key={item.attemptId}>
                <HistoryCard item={item} {...settings} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <DataTablePagination pagination={data.pagination} onPageChange={onPageChange} />
    </>
  );
}
