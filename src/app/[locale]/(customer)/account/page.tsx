import type { Metadata } from "next";
import { cn } from "cn";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { AccountShell } from "./_components/account-shell";
import { getUser } from "./_services/account.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("title") }) };
}

export default async function AccountPage() {
  const t = await getTranslations("AccountPage");

  return (
    <AccountShell title={t("title")}>
      <Profile />
    </AccountShell>
  );
}

async function Profile() {
  const user = await getUser();
  const t = await getTranslations("AccountPage");

  const rows = [
    { label: t("name"), value: user.name },
    { label: t("phone"), value: user.phoneNumber ?? t("noPhone") },
    { label: t("email"), value: user.email },
  ];

  return (
    <>
      <h2 className="text-2xl leading-8.75 font-bold wrap-anywhere">
        {t("welcome", { name: user.name.split(" ")[0] })}
      </h2>
      <dl className="flex flex-col gap-3.5">
        {rows.map(({ label, value }) => (
          <div key={label} className="flex justify-between gap-4 text-sm">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 font-bold wrap-anywhere"><bdi>{value}</bdi></dd>
          </div>
        ))}
      </dl>
      <Link href="/account/edit" className={cn(buttonVariants(), "self-end")}>
        {t("edit.link")}
      </Link>
    </>
  );
}
