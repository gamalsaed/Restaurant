import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { notFound } from "next/navigation";
import { ReorderButton } from "@/features/reorder/_components/reorder-button";
import { Link } from "@/i18n/navigation";
import { OrderStatusBadge } from "@/shared/components/order-status-badge";
import { AccountShell } from "../../_components/account-shell";
import { getUser } from "../../_services/account.service";
import { getCustomerOrderByNumber } from "../_services/order.service";
import type { OrderDetailsProps } from "../_types/order.types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("orders.detailsTitle") }) };
}

export default async function OrderPage({
  params,
}: PageProps<"/[locale]/account/orders/[number]">) {
  const t = await getTranslations("AccountPage.orders");

  return (
    <AccountShell title={t("detailsTitle")}>
      {params.then(({ number }) => (
        <OrderDetails number={number} />
      ))}
    </AccountShell>
  );
}

async function OrderDetails({ number }: OrderDetailsProps) {
  const { id } = await getUser();
  const order = await getCustomerOrderByNumber(id, number);
  if (!order) notFound();

  const t = await getTranslations("AccountPage.orders");
  const format = await getFormatter();
  const isEnglish = (await getLocale()) === "en";

  const rows = [
    {
      label: t("date"),
      value: format.dateTime(order.createdAt, {
        day: "numeric",
        month: "long",
        hour: "numeric",
        minute: "2-digit",
      }),
    },
    { label: t("address"), value: order.address ?? "—" },
    { label: t("payment"), value: t(`paymentMethod.${order.paymentMethod}`) },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[22px] leading-8 font-bold">
          {t.rich("orderNumber", {
            number: String(order.number),
            bdi: (chunks) => <bdi className="whitespace-nowrap">{chunks}</bdi>,
          })}
        </h2>
        <OrderStatusBadge status={order.status} />
      </div>

      {/* Tracking opens by order.id, only this page uses the number */}
      <Link
        href={`/orders/${encodeURIComponent(order.id)}/tracking`}
        className={buttonVariants({ className: "w-full sm:w-auto sm:self-start" })}
      >
        {t("track")}
      </Link>
      {order.status === "DELIVERED" && (
        <ReorderButton
          orderId={order.id}
          variant="outline"
          className="w-full sm:w-auto sm:self-start"
        />
      )}

      <dl className="flex flex-col gap-3.5 text-sm">
        {rows.map(({ label, value }) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-end font-bold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>

      <Card className="gap-3 p-4 md:p-5.5">
        <h3 className="text-[21px] leading-7.5 font-bold">{t("summary")}</h3>
        <dl className="flex flex-col gap-3 text-sm">
          {order.items.map((item) => {
            const choices = [
              (isEnglish && item.variantNameEn) || item.variantNameAr,
              item.weightGrams && t("weight", { grams: item.weightGrams }),
              ...item.extras.map((extra) => (isEnglish && extra.nameEn) || extra.nameAr),
            ].filter(Boolean);

            return (
              <div key={item.id} className="flex justify-between gap-4">
                <dt className="min-w-0 text-muted-foreground">
                  {t("item", {
                    name: (isEnglish && item.productNameEn) || item.productNameAr,
                    quantity: item.quantity,
                  })}
                  {choices.length > 0 && (
                    <span className="block text-xs">{choices.join(" • ")}</span>
                  )}
                </dt>
                <dd className="shrink-0 font-bold">{t("price", { price: item.lineTotal })}</dd>
              </div>
            );
          })}
          {order.couponCode && (
            <div className="flex justify-between gap-4">
              <dt className="min-w-0 text-muted-foreground">
                {t("discount")} <bdi>{order.couponCode}</bdi>
              </dt>
              <dd className="shrink-0 font-bold text-success">
                <bdi>{t("minusPrice", { price: order.discount })}</bdi>
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{t("delivery")}</dt>
            <dd className="shrink-0 font-bold">{t("price", { price: order.deliveryFee })}</dd>
          </div>
          <Separator />
          <div className="flex justify-between gap-4 font-bold">
            <dt>{t("total")}</dt>
            <dd className="shrink-0">{t("price", { price: order.total })}</dd>
          </div>
        </dl>
      </Card>
    </>
  );
}
