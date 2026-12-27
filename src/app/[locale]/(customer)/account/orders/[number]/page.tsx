import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { redirect } from "@/i18n/navigation";
import { OrderStatusBadge } from "@/shared/components/order-status-badge";
import { AccountShell } from "../../_components/account-shell";
import { getUser } from "../../_services/account.service";
import { OrderAgainButton } from "../_components/order-again-button";
import { orders } from "../_services/order.service";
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
  await getUser();
  const order = orders.find((order) => String(order.number) === number);
  if (!order) return redirect({ href: "/not-allowed", locale: await getLocale() });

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
    { label: t("address"), value: order.address },
    { label: t("payment"), value: t(`paymentMethod.${order.paymentMethod}`) },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[22px] leading-8 font-bold">
          {t.rich("orderNumber", {
            number: number,
            bdi: (chunks) => <bdi className="whitespace-nowrap">{chunks}</bdi>,
          })}
        </h2>
        <OrderStatusBadge status={order.status} />
      </div>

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
        <p className="text-xs text-muted-foreground">{t("sampleData")}</p>
      </Card>

      <OrderAgainButton items={order.items} className="w-full" />
    </>
  );
}
