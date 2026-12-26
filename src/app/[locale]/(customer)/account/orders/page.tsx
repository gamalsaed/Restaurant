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
import { AccountShell } from "../_components/account-shell";
import { getUser } from "../_services/account.service";
import { OrderAgainButton } from "./_components/order-again-button";
import { orders } from "./_services/order.service";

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
  await getUser();
  const t = await getTranslations("AccountPage.orders");
  const tStatus = await getTranslations("OrderStatus");
  const format = await getFormatter();

  return (
    <>
      <ItemGroup className="gap-3.5">
        {orders.map(({ number, status, createdAt, total, items }) => (
          <Item key={number} role="listitem" variant="outline" className="gap-2 bg-background p-4">
            <ItemContent className="basis-full">
              <ItemTitle className="text-base font-bold">
                <bdi>{t("number", { number: String(number) })}</bdi>
                <span aria-hidden="true">/</span>
                {tStatus(status)}
              </ItemTitle>
              <ItemDescription className="text-[13px]">
                {format.dateTime(createdAt, { day: "numeric", month: "long" })}
                {" • "}
                {t("price", { price: total })}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <OrderAgainButton
                items={items}
                className="bg-error-surface text-primary-hover hover:bg-cream"
              />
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
      <p className="text-xs text-muted-foreground">{t("sampleData")}</p>
    </>
  );
}
