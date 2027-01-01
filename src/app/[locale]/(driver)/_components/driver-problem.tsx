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
import type { DriverProblemProps } from "../_types/driver.types";

function getProblem(status: unknown) {
  // The same words for an order that doesn't exist and one that is someone else's
  if (status === 400 || status === 404) return "notFound";
  if (status === 401) return "signedOut";
  if (status === 403) return "forbidden";
  return "failed";
}

const links = { notFound: "/driver", signedOut: "/session-expired", forbidden: "/not-allowed" };

// Instead of the page
export function DriverProblem({ error, onRetry }: DriverProblemProps) {
  const t = useTranslations("Driver.problems");
  const problem = getProblem(error.cause);

  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CircleAlert aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle className="text-2xl leading-9">{t(`${problem}.title`)}</EmptyTitle>
        <EmptyDescription>{t(`${problem}.description`)}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {problem === "failed" ? (
          <Button onClick={onRetry} className="w-full">
            {t("failed.action")}
          </Button>
        ) : (
          <Link href={links[problem]} className={buttonVariants({ className: "w-full" })}>
            {t(`${problem}.action`)}
          </Link>
        )}
      </EmptyContent>
    </Empty>
  );
}
