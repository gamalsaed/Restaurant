import { Archive, Ban } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useOrderFormat } from "../../../orders/[orderId]/_hooks/use-order-format";
import type { CustomerAccountNoticeProps } from "../_types/customer-details.types";

// Why the account is closed. Nothing to show for an active one
export function CustomerAccountNotice({ customer, ...settings }: CustomerAccountNoticeProps) {
  const t = useTranslations("Admin.Customers.Details.Notice");
  const format = useOrderFormat(settings);
  const { accountStatus, archivedAt, suspension } = customer;

  return (
    <>
      {accountStatus === "ARCHIVED" && (
        <Alert variant="info" role="note">
          <Archive aria-hidden="true" />
          <AlertTitle>{t("archived")}</AlertTitle>
          <AlertDescription>
            {t("archivedText")}
            {archivedAt && (
              <span className="block">{t("archivedAt", { date: format.day(archivedAt) })}</span>
            )}
          </AlertDescription>
        </Alert>
      )}
      {suspension && (
        <Alert variant="warning" role="note">
          <Ban aria-hidden="true" />
          <AlertTitle>{t(accountStatus === "ARCHIVED" ? "wasSuspended" : "suspended")}</AlertTitle>
          <AlertDescription className="wrap-anywhere">
            <span className="block whitespace-pre-line">
              {t.rich("reason", {
                reason: suspension.reason || t("noReason"),
                bdi: (chunks) => <bdi>{chunks}</bdi>,
              })}
            </span>
            {suspension.until && (
              <span className="block">{t("until", { date: format.day(suspension.until) })}</span>
            )}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
