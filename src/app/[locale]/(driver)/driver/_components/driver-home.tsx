"use client";

import { Package } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { DriverProblem } from "../../_components/driver-problem";
import { useDriverOrders } from "../../_hooks/use-driver-queries";
import type { DriverPageProps } from "../../_types/driver.types";
import { OrderCard } from "./order-card";
import { ShiftCard } from "./shift-card";

export function DriverHome({ userId, ...format }: DriverPageProps) {
  const t = useTranslations("Driver.home");
  const { data, error, refetch } = useDriverOrders(userId);

  if (!data && error) return <DriverProblem error={error} onRetry={() => refetch()} />;

  const stats = data && [
    { label: "active", value: data.orders.length, className: "text-primary" },
    { label: "delivered", value: data.today.delivered, className: "text-success" },
    { label: "failed", value: data.today.failed, className: "text-warning" },
  ] as const;

  return (
    <>
      <ShiftCard userId={userId} />
      {!data || !stats ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <>
          {/* What is on the screen may be old */}
          {error && <ErrorBox error={t("outdated")} />}
          <dl className="grid grid-cols-3 gap-2.5">
            {stats.map(({ label, value, className }) => (
              <div
                key={label}
                className="flex flex-col-reverse items-center rounded-xl border bg-card px-2 py-3 text-center"
              >
                <dt className="text-xs text-muted-foreground">{t(`stats.${label}`)}</dt>
                <dd className={`text-2xl font-bold ${className}`}>{value}</dd>
              </div>
            ))}
          </dl>
          <section aria-labelledby="orders-title" className="flex flex-col gap-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <h1 id="orders-title" className="text-xl font-bold">
                {t("title")}
              </h1>
              {data.orders.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  {t("count", { count: data.orders.length })}
                </p>
              )}
            </div>
            {data.orders.length === 0 ? (
              <NoOrders />
            ) : (
              <ul className="grid gap-3.5 md:grid-cols-2">
                {data.orders.map((order) => (
                  <li key={order.attemptId}>
                    <OrderCard order={order} {...format} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

function NoOrders() {
  const t = useTranslations("Driver.home.empty");

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Package aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle className="text-xl leading-8">{t("title")}</EmptyTitle>
        <EmptyDescription>{t("description")}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href="/driver/history" className={buttonVariants({ variant: "outline" })}>
          {t("history")}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
