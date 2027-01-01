import type { Metadata } from "next";
import { cn } from "cn";
import { getFormatter, getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Link } from "@/i18n/navigation";
import { OrderStatusBadge } from "@/shared/components/order-status-badge";
import { AccountShell } from "../_components/account-shell";
import { getUser } from "../_services/account.service";
import { getCustomerOrders } from "./_services/order.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("orders.title") }) };
}

export default async function OrdersPage() {
  const t = await getTranslations("AccountPage.orders");

  return (
    <AccountShell title={t("title")}>
      <Orders />
    </AccountShell>
  );
}

async function Orders() {
  const { id } = await getUser();
  const orders = await getCustomerOrders(id);
  const t = await getTranslations("AccountPage.orders");
  const format = await getFormatter();

  if (!orders.length) return <p className="text-sm text-muted-foreground">{t("empty")}</p>;

  return (
    <ItemGroup className="gap-3.5">
      {orders.map(({ number, status, createdAt, total }) => (
        <Item key={number} role="listitem" variant="outline" className="gap-2 bg-background p-4">
          <ItemContent className="basis-full">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ItemTitle className="text-lg font-black">
                <bdi>{t("number", { number: String(number) })}</bdi>
              </ItemTitle>
              <OrderStatusBadge status={status} />
            </div>
            <ItemDescription className="text-[13px]">
              {format.dateTime(createdAt, { day: "numeric", month: "long" })}
              {" • "}
              {t("price", { price: total })}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Link
              href={`/account/orders/${number}`}
              aria-label={t("detailsOf", { number: String(number) })}
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              {t("details")}
            </Link>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}
