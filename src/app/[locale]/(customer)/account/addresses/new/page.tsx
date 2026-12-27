import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/app/[locale]/(customer)/account/_components/account-shell";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import { AddressForm } from "../_components/address-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("addresses.add") }) };
}

export default async function NewAddressPage() {
  const t = await getTranslations("AccountPage.addresses");

  return (
    <AccountShell title={t("add")}>
      <NewAddress />
    </AccountShell>
  );
}

async function NewAddress() {
  await getUser();
  return <AddressForm />;
}
