"use client";

import { useCallback, useMemo, useState } from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdminCoupon } from "@/shared/_types/admin-coupons.types";
import type { DataTableFeatures } from "@/shared/_types/data-table.types";
import { DataTable } from "@/shared/components/data-table/data-table";
import { useOrderFormat } from "../../orders/[orderId]/_hooks/use-order-format";
import { useCoupons } from "../_hooks/use-coupons";
import { CouponDialog } from "./coupon-dialog";
import { CouponStatusButton } from "./coupon-status-button";

const column = createColumnHelper<DataTableFeatures, AdminCoupon>();

const stateColors = {
  ACTIVE: "success",
  UPCOMING: "info",
  EXPIRED: "neutral",
  DISABLED: "error",
} as const;

type CouponsManagementProps = { userId: string; timeZone: string; currency: string };

export function CouponsManagement({ userId, timeZone, currency }: CouponsManagementProps) {
  const t = useTranslations("Admin.Coupons");
  const format = useFormatter();
  const { price } = useOrderFormat({ timeZone, currency });
  const coupons = useCoupons(userId);
  const [isOpen, setIsOpen] = useState(false);
  // A copy from the moment it was opened, so a refresh of the list can't hide someone else's change.
  // Without one the dialog adds a new coupon
  const [opened, setOpened] = useState<AdminCoupon>();
  // A new key gives a form with its own values
  const [formKey, setFormKey] = useState(0);

  const open = useCallback((coupon?: AdminCoupon) => {
    setOpened(coupon);
    setFormKey((key) => key + 1);
    setIsOpen(true);
  }, []);

  const columns = useMemo(() => {
    // A date without a time is read as UTC, so write it in UTC too or the day can change
    const day = (date: string) =>
      format.dateTime(new Date(date), { timeZone: "UTC", dateStyle: "medium", numberingSystem: "latn" });

    return column.columns([
      column.accessor("code", {
        header: t("code"),
        cell: ({ getValue }) => <bdi className="font-bold">{getValue()}</bdi>,
      }),
      column.accessor("value", {
        header: t("discount"),
        meta: { className: "min-w-40 whitespace-normal" },
        cell: ({ row: { original: coupon } }) => (
          <>
            <bdi>{coupon.type === "PERCENT" ? `${coupon.value}%` : price(coupon.value)}</bdi>
            {coupon.maxDiscount !== null && (
              <span className="block text-xs text-muted-foreground">
                {t("upTo", { amount: price(coupon.maxDiscount) })}
              </span>
            )}
            {coupon.minimumOrder !== null && (
              <span className="block text-xs text-muted-foreground">
                {t("from", { amount: price(coupon.minimumOrder) })}
              </span>
            )}
          </>
        ),
      }),
      column.accessor("startsOn", {
        header: t("period"),
        cell: ({ row: { original: coupon } }) => (
          <>
            <span className="block">{day(coupon.startsOn)}</span>
            <span className="block">{day(coupon.endsOn)}</span>
          </>
        ),
      }),
      column.accessor("uses", {
        header: t("uses"),
        cell: ({ row: { original: coupon } }) => (
          <>
            {coupon.maxUses === null
              ? t("usesCount", { uses: coupon.uses })
              : t("usesOf", { uses: coupon.uses, max: coupon.maxUses })}
            {coupon.maxUsesPerCustomer !== null && (
              <span className="block text-xs text-muted-foreground">
                {t("perCustomer", { max: coupon.maxUsesPerCustomer })}
              </span>
            )}
          </>
        ),
      }),
      column.accessor("state", {
        header: t("state"),
        cell: ({ getValue }) => (
          <Badge variant={stateColors[getValue()]}>{t(`states.${getValue()}`)}</Badge>
        ),
      }),
      column.display({
        id: "actions",
        header: t("actions"),
        cell: ({ row: { original: coupon } }) => (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="outline"
              className="min-w-0 px-3 text-xs lg:h-9"
              aria-haspopup="dialog"
              aria-label={t("editCoupon", { code: coupon.code })}
              onClick={() => open(coupon)}
            >
              {t("edit")}
            </Button>
            <CouponStatusButton userId={userId} coupon={coupon} />
          </div>
        ),
      }),
    ]);
  }, [t, format, price, userId, open]);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button aria-haspopup="dialog" onClick={() => open()}>
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
      <div className="mt-5">
        <DataTable
          label={t("title")}
          data={coupons.data?.data}
          columns={columns}
          getRowId={(coupon) => coupon.id}
          // Not isLoading, that one is false while the computer is offline
          isLoading={coupons.isPending}
          isFetching={coupons.isFetching}
          skeletonRows={4}
          isError={coupons.isError}
          errorMessage={t("loadError")}
          onRetry={coupons.refetch}
          emptyMessage={t("empty")}
        />
      </div>
      <CouponDialog
        userId={userId}
        timeZone={timeZone}
        opened={opened}
        formKey={formKey}
        open={isOpen}
        onOpenChange={setIsOpen}
      />
    </>
  );
}
