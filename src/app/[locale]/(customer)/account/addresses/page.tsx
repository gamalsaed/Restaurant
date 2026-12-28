import { cn } from "cn";
import { MapPin, Plus } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/app/[locale]/(customer)/account/_components/account-shell";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Link } from "@/i18n/navigation";
import { getCustomerAddresses } from "@/shared/_services/address.service";
import { getUser } from "../_services/account.service";
import { DeleteAddressButton } from "./_components/delete-address-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("addresses.title") }) };
}

export default async function AddressesPage() {
  const t = await getTranslations("AccountPage.addresses");

  return (
    <AccountShell title={t("title")}>
      <Addresses />
    </AccountShell>
  );
}

async function Addresses() {
  const { id: customerId } = await getUser();
  const addresses = await getCustomerAddresses(customerId, "oldest");
  const t = await getTranslations("AccountPage.addresses");
  const comma = (await getLocale()) === "ar" ? "، " : ", ";

  return (
    <>
      {addresses.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MapPin aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ItemGroup className="gap-3.5">
          {addresses.map(({ id, label, formattedAddress, buildingNumber, floor, apartment }) => {
            const building = [
              buildingNumber && t("buildingValue", { value: buildingNumber }),
              floor && t("floorValue", { value: floor }),
              apartment && t("apartmentValue", { value: apartment }),
            ].filter(Boolean);

            return (
              <Item key={id} role="listitem" variant="outline" className="gap-2 bg-background p-4">
                <ItemContent className="min-w-0 basis-full">
                  <ItemTitle className="text-base font-bold wrap-anywhere">
                    <bdi>{label}</bdi>
                  </ItemTitle>
                  <ItemDescription className="line-clamp-none text-[13px] wrap-anywhere">
                    <bdi>{formattedAddress}</bdi>
                    {building.length > 0 && ` • ${building.join(comma)}`}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Link
                    href={`/account/addresses/${id}`}
                    aria-label={t("editOf", { label })}
                    className={cn(buttonVariants({ variant: "outline" }))}
                  >
                    <MapPin aria-hidden="true" />
                    {t("edit")}
                  </Link>
                  <DeleteAddressButton id={id} label={label} />
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      )}
      <Link href="/account/addresses/new" className={cn(buttonVariants(), "w-full")}>
        <Plus aria-hidden="true" />
        {t("add")}
      </Link>
    </>
  );
}
