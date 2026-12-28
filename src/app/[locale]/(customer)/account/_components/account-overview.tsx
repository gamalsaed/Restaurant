import { cn } from "cn";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getUser } from "../_services/account.service";

export async function AccountOverview() {
  const { name, email, phoneNumber } = await getUser();
  const t = await getTranslations("AccountPage");

  // Two words, because the first one alone breaks names like "عبد الرحمن"
  const shortName = name.trim().split(/\s+/).slice(0, 2).join(" ");

  const rows = [
    { label: t("overview.name"), value: <bdi>{name}</bdi> },
    {
      label: t("phone"),
      value: phoneNumber ? <bdi dir="ltr">{phoneNumber}</bdi> : t("overview.notProvided"),
    },
    { label: t("email"), value: <bdi dir="ltr">{email}</bdi> },
  ];

  return (
    <>
      <h2 className="text-2xl leading-8.75 font-black wrap-anywhere">
        {t("overview.welcome", { name: shortName })}
      </h2>

      <dl className="flex flex-col gap-3.5 text-sm">
        {rows.map(({ label, value }) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-end font-bold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>

      <Link href="/account/profile" className={cn(buttonVariants(), "self-end")}>
        {t("overview.edit")}
      </Link>
    </>
  );
}
