import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import type { NotificationsErrorProps } from "../_types/notification.types";

export function NotificationsError({ error, onRetry }: NotificationsErrorProps) {
  const t = useTranslations();
  const linkClass = buttonVariants({ variant: "outline" });

  // The session ended or the account was blocked while the page was open
  if (error.cause === 401) {
    return (
      <>
        <ErrorBox error={t("SessionExpired.title")} />
        <Link href="/session-expired" className={linkClass}>
          {t("SessionExpired.signIn")}
        </Link>
      </>
    );
  }
  if (error.cause === 403) {
    return (
      <>
        <ErrorBox error={t("NotAllowed.title")} />
        <Link href="/not-allowed" className={linkClass}>
          {t("NotAllowed.switchAccount")}
        </Link>
      </>
    );
  }

  return (
    <>
      <ErrorBox error={t("Notifications.loadError")} />
      <Button type="button" variant="outline" onClick={onRetry}>
        {t("ErrorPage.retry")}
      </Button>
    </>
  );
}
