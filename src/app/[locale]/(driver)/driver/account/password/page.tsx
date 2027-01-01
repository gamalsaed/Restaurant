import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PasswordForm } from "@/shared/components/password-form";
import { InfoNote } from "../../../_components/info-note";
import { PageTitle } from "../../../_components/page-title";
import { getDriver } from "../../../_services/driver.service";

export default async function DriverPasswordPage() {
  const t = await getTranslations("Driver.password");
  return (
    <>
      <PageTitle title={t("title")} description={t("description")} backHref="/driver/account" />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Password />
      </Suspense>
      <InfoNote title={t("noteTitle")}>{t("note")}</InfoNote>
    </>
  );
}

async function Password() {
  await getDriver();
  return (
    <Card className="px-4">
      <PasswordForm />
    </Card>
  );
}
