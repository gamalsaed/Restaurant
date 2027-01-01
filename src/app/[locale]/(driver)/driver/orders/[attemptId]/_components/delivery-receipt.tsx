import { Check, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { DeliveryReceipt } from "@/shared/_types/driver-orders.types";
import { useDriverFormat } from "../../../../_hooks/use-driver-format";
import { useDriverOrders } from "../../../../_hooks/use-driver-queries";
import type { DriverPageProps } from "../../../../_types/driver.types";

export function DeliveryReceiptView({
  receipt,
  userId,
  ...settings
}: DriverPageProps & { receipt: DeliveryReceipt }) {
  const t = useTranslations("Driver");
  const format = useDriverFormat(settings);
  const isDelivered = receipt.status === "DELIVERED";
  const kind = isDelivered ? "delivered" : "failed";
  const Icon = isDelivered ? Check : TriangleAlert;
  // With deliveries still waiting, going back to them is the next thing to do
  const remaining = useDriverOrders(userId).data?.orders.length ?? 0;

  const historyLink = (
    <Link
      href={`/driver/history?outcome=${kind}`}
      className={buttonVariants({ variant: remaining ? "outline" : "default" })}
    >
      {t("receipt.history")}
    </Link>
  );
  const backLink = (
    <Link href="/driver" className={buttonVariants({ variant: remaining ? "default" : "outline" })}>
      {remaining ? t("receipt.next", { count: remaining }) : t("receipt.back")}
    </Link>
  );

  const rows = [
    { label: t("receipt.order"), value: <bdi>#B-{receipt.orderNumber}</bdi> },
    ...(receipt.completedAt
      ? [
          {
            label: t(`receipt.${kind}.time`),
            value: `${format.day(receipt.completedAt)} · ${format.time(receipt.completedAt)}`,
          },
        ]
      : []),
    ...(receipt.status === "DELIVERED"
      ? [{ label: t("receipt.collected"), value: format.price(receipt.collected) }]
      : [
          {
            label: t("receipt.reason"),
            value: t(`failureReasons.${receipt.failureReason ?? "OTHER"}`),
          },
          ...(receipt.failureNote
            ? [{ label: t("receipt.note"), value: <span dir="auto">{receipt.failureNote}</span> }]
            : []),
        ]),
  ];

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      {/* It takes the order's place after a save, so it is read out */}
      <div role="status" className="flex flex-col items-center gap-3 text-center">
        <span
          className={`flex size-16 items-center justify-center rounded-xl ${isDelivered ? "bg-success-surface text-success" : "bg-warning-surface text-warning"}`}
        >
          <Icon aria-hidden="true" className="size-7" />
        </span>
        <h2 className="text-2xl font-bold">{t(`receipt.${kind}.title`)}</h2>
        <p className="text-muted-foreground">{t(`receipt.${kind}.description`)}</p>
      </div>
      <Card className="px-4">
        <dl className="flex flex-col gap-3">
          {rows.map(({ label, value }) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-bold wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <div className="flex flex-col gap-2.5">
        {remaining ? backLink : historyLink}
        {remaining ? historyLink : backLink}
      </div>
    </div>
  );
}
