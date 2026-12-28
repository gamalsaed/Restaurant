import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import { AddressEditor } from "@/shared/components/address-editor/address-editor";
import { AddressEditorShell } from "@/shared/components/address-editor/address-editor-shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AddressPage");
  return { title: t("metaTitle") };
}

export default async function AddNewAddressPage() {
  const t = await getTranslations("AddressPage");

  return (
    <AddressEditorShell title={t("title")} description={t("description")}>
      <CheckoutAddress />
    </AddressEditorShell>
  );
}

// An address belongs to an account, so guests sign in first
async function CheckoutAddress() {
  await getUser();
  return <AddressEditor mode="create" source="checkout" />;
}
