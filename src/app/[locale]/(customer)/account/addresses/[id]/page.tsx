import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Link } from "@/i18n/navigation";
import { getCustomerAddress } from "@/shared/_services/address.service";
import { AddressEditor } from "@/shared/components/address-editor/address-editor";
import { AddressEditorShell } from "@/shared/components/address-editor/address-editor-shell";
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
    <AddressEditorShell title={t("editTitle")} description={t("editDescription")}>
      {params.then(({ id }) => (
        <EditAddress id={id} />
      ))}
    </AddressEditorShell>
  );
}

async function EditAddress({ id }: EditAddressProps) {
  const { id: customerId } = await getUser();
  const address = await getCustomerAddress(customerId, id);
  // Someone else's address looks missing too, so we never say that it exists
  if (!address) return <AddressNotFound />;

  return <AddressEditor mode="edit" source="account" initialAddress={address} />;
}

async function AddressNotFound() {
  const t = await getTranslations("AccountPage.addresses");

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MapPin aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{t("notFoundTitle")}</EmptyTitle>
        <EmptyDescription>{t("notFoundDescription")}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href="/account/addresses" className={buttonVariants()}>
          {t("backToList")}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
