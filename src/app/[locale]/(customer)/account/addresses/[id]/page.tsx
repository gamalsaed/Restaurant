import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/app/[locale]/(customer)/account/_components/account-shell";
import { redirect } from "@/i18n/navigation";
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
  // Looks only in the customer's own addresses, so we never say if someone else has this one
  const address = (await getAddresses()).find((address) => address.id === id);
  if (!address) return redirect({ href: "/not-allowed", locale: await getLocale() });

  return <AddressForm address={address} />;
}
