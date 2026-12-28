import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import { AddressEditor } from "@/shared/components/address-editor/address-editor";
import { AddressEditorShell } from "@/shared/components/address-editor/address-editor-shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("addresses.add") }) };
}

export default async function NewAddressPage() {
  const t = await getTranslations();

  return (
    <AddressEditorShell
      title={t("AccountPage.addresses.add")}
      description={t("AddressPage.description")}
    >
      <NewAddress />
    </AddressEditorShell>
  );
}

async function NewAddress() {
  await getUser();
  return <AddressEditor mode="create" source="account" />;
}
