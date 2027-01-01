"use client";

import { ChevronLeft, CircleCheck, Globe, LockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useSwitchLocale } from "@/hooks/use-switch-locale";
import { Link } from "@/i18n/navigation";
import { DriverProblem } from "../../../_components/driver-problem";
import { InfoNote } from "../../../_components/info-note";
import { useDriverAccount } from "../../../_hooks/use-driver-queries";
import { SignOutDialog } from "./sign-out-dialog";

export function AccountMenu({ userId }: { userId: string }) {
  const t = useTranslations("Driver");
  const tNavbar = useTranslations("Navbar");
  const { nextLocale, switchLocale } = useSwitchLocale();
  const { data: account, error, refetch } = useDriverAccount(userId);
  const arrow = (
    <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground ltr:rotate-180" />
  );

  if (!account && !error) return <Skeleton className="h-96 w-full" />;

  return (
    <>
      {account ? (
        <section className="rounded-xl bg-sidebar p-4.5 text-sidebar-foreground wrap-anywhere">
          <p className="text-xl font-bold">{account.name}</p>
          <p className="mt-1 text-sm text-sand">
            {t("account.role")} / <bdi>DRV-{String(account.number).padStart(3, "0")}</bdi>
          </p>
          {account.phone && (
            <p className="mt-1 text-sm">
              <bdi dir="ltr">{account.phone}</bdi>
            </p>
          )}
        </section>
      ) : (
        // Signing out has to work even when nothing loads
        error && <DriverProblem error={error} onRetry={() => refetch()} />
      )}

      <div className="flex flex-col gap-2.5">
        {account && (
          <Item
            variant="outline"
            className="min-h-16 flex-nowrap bg-card"
            render={<Link href="/driver/account/availability" />}
          >
            <ItemMedia variant="icon" className="text-primary">
              <CircleCheck aria-hidden="true" className="size-5" />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="font-bold">{t("availability.title")}</ItemTitle>
              <ItemDescription>
                {t(`availability.states.${account.state}`)}
                {!account.isAvailable && account.state !== "UNAVAILABLE" && (
                  <> · {t("availability.offWhileWorking")}</>
                )}
              </ItemDescription>
            </ItemContent>
            {arrow}
          </Item>
        )}
        <Item
          variant="outline"
          className="min-h-16 flex-nowrap bg-card"
          render={<Link href="/driver/account/password" />}
        >
          <ItemMedia variant="icon" className="text-primary">
            <LockKeyhole aria-hidden="true" className="size-5" />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="font-bold">{t("password.title")}</ItemTitle>
            <ItemDescription>{t("account.passwordHint")}</ItemDescription>
          </ItemContent>
          {arrow}
        </Item>
        <Item
          variant="outline"
          className="min-h-16 cursor-pointer flex-nowrap bg-card text-start"
          render={<button type="button" lang={nextLocale} onClick={switchLocale} />}
        >
          <ItemMedia variant="icon" className="text-primary">
            <Globe aria-hidden="true" className="size-5" />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="font-bold">{tNavbar("otherLanguage")}</ItemTitle>
          </ItemContent>
          {arrow}
        </Item>
        <SignOutDialog />
      </div>

      <InfoNote title={t("account.dataTitle")}>{t("account.data")}</InfoNote>
    </>
  );
}
