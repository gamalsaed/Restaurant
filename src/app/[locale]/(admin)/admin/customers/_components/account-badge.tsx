import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { AccountStatus } from "@/features/admin-customers/_types/admin-customers.types";

const variants = { ACTIVE: "success", SUSPENDED: "error", ARCHIVED: "neutral" } as const;

export function AccountBadge({ status }: { status: AccountStatus }) {
  const t = useTranslations("Admin.Customers.Status");

  return (
    <Badge variant={variants[status]} className="h-6 rounded-md px-2">
      <span aria-hidden="true" className="size-1.25 rounded-full bg-current" />
      {t(status)}
    </Badge>
  );
}
