"use client";

import { useTranslations } from "next-intl";
import { useAdminOrders } from "@/features/admin-orders/_hooks/use-admin-orders";
import { Link } from "@/i18n/navigation";

export function PendingOrderAlert({ userId }: { userId: string }) {
  const t = useTranslations("Admin.Tools");
  const { data, error } = useAdminOrders({
    userId,
    filters: { page: 1, limit: 1, sort: "asc", sortBy: "createdAt", status: "PENDING" },
  });
  if (error) return <p role="status">{t("pendingError")}</p>;
  const order = data?.data[0];
  if (!data || !order) return null;
  return (
    <div role="status" className="flex flex-wrap justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 font-bold text-amber-950">
      <Link className="underline" href="/admin/orders?status=PENDING">
        {t("waiting")} ({data.pagination.total})
      </Link>
      <Link className="underline" href={"/admin/orders/" + order.id}>
        {t("open")} <bdi>#{order.number}</bdi>
      </Link>
    </div>
  );
}
