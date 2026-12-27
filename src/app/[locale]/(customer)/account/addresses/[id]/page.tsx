import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AccountShell } from "@/app/[locale]/(customer)/account/_components/account-shell";
import { AddressForm } from "../_components/address-form";
import { getAddresses } from "../_services/address.service";
import type { EditAddressProps } from "../_types/address.types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("addresses.editTitle") }) };
}

export default async function EditAddressPage({
  params,
}: PageProps<"/[locale]/account/addresses/[id]">) {
  const t = await getTranslations("AccountPage.addresses");

  return (
    <AccountShell title={t("editTitle")}>
      {params.then(({ id }) => (
        <EditAddress id={id} />
      ))}
    </AccountShell>
  );
}

async function EditAddress({ id }: EditAddressProps) {
  // Looks only in the customer's own addresses
  const address = (await getAddresses()).find((address) => address.id === id);
  if (!address) notFound();

  return <AddressForm address={address} />;
}
