import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Link } from "@/i18n/navigation";
import type { AccountProblemProps } from "../_types/account-details.types";

function getProblem(status: unknown) {
  if (status === 400 || status === 404) return "notFound";
  if (status === 401) return "signedOut";
  if (status === 403) return "forbidden";
  return "failed";
}

// Instead of the account. The way back to the list is already in the header
export function AccountProblem({ namespace, status, onRetry }: AccountProblemProps) {
  const t = useTranslations(namespace);
  const problem = getProblem(status);

  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CircleAlert aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle className="text-2xl leading-9">{t(`${problem}.title`)}</EmptyTitle>
        <EmptyDescription>{t(`${problem}.description`)}</EmptyDescription>
      </EmptyHeader>
      {problem === "failed" && (
        <EmptyContent>
          <Button onClick={onRetry}>{t("retry")}</Button>
        </EmptyContent>
      )}
      {problem === "signedOut" && (
        <EmptyContent>
          <Link href="/sign-in" className={buttonVariants()}>
            {t("signIn")}
          </Link>
        </EmptyContent>
      )}
    </Empty>
  );
}
