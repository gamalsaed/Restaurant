"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAdminCustomer } from "@/features/admin-customers/_hooks/use-admin-customer";
import { getCustomerCode } from "@/features/admin-customers/_utils/customer.utils";
import {
  customersUrlParsers,
  getCustomersHref,
} from "@/features/admin-customers/_utils/customers-filters.utils";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { AccountNotice } from "../../../../_components/account-notice";
import { AccountProblem } from "../../../../_components/account-problem";
import { ltr } from "../../../orders/[orderId]/_components/order-details-header";
import type { CustomerDetailsProps } from "../_types/customer-details.types";
import { CustomerAccountCard } from "./customer-account-card";
import { CustomerAddresses } from "./customer-addresses";
import { CustomerDetailsSkeleton } from "./customer-details-skeleton";
import { CustomerOrderHistory } from "./customer-order-history";
import { CustomerPersonalInfo } from "./customer-personal-info";

export function CustomerDetails({ userId, customerId, ...settings }: CustomerDetailsProps) {
  const t = useTranslations("Admin.Customers.Details");
  // The list's page and status, they came along in the URL
  const [url] = useQueryStates(customersUrlParsers);
  const { data, error, isPending, isFetching, refetch } = useAdminCustomer(userId, customerId);

  // The customer was there before and now isn't, so what we still have is wrong
  const isGone = error?.cause === 404;
  const customer = isGone ? undefined : data?.data;
  const listHref = getCustomersHref(url);

  async function reload() {
    const result = await refetch();
    return result.isSuccess ? result.data.data : undefined;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl leading-9 font-bold wrap-anywhere">
            {customer ? <bdi>{customer.name}</bdi> : t("title")}
          </h1>
          {customer && (
            <p className="text-[13px] leading-5 text-muted-foreground">
              {t.rich("subtitle", { code: getCustomerCode(customer.number), ltr })}
            </p>
          )}
        </div>
        <Link href={listHref} className={buttonVariants({ variant: "outline" })}>
          <ChevronLeft aria-hidden="true" />
          {t("backToList")}
        </Link>
      </div>

      {isPending && <CustomerDetailsSkeleton />}
      {error && !customer && (
        <AccountProblem
          namespace="Admin.Customers.Details.Problems"
          status={error.cause}
          onRetry={refetch}
        />
      )}

      {customer && (
        <>
          {error && (
            <div className="flex flex-wrap items-center gap-3">
              <ErrorBox error={t("Problems.refresh")} />
              <Button variant="outline" loading={isFetching} onClick={() => refetch()}>
                {t("Problems.retry")}
              </Button>
            </div>
          )}

          <AccountNotice
            namespace="Admin.Customers.Details.Notice"
            account={customer}
            {...settings}
          />

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2.8fr)_minmax(0,1fr)]">
            <Card className="gap-0 p-4 md:p-5">
              <h2 className="sr-only">{t("profile")}</h2>
              <CustomerPersonalInfo customer={customer} {...settings} />
              <CustomerOrderHistory userId={userId} customerId={customerId} {...settings} />
              <CustomerAddresses addresses={customer.addresses} />
            </Card>
            <CustomerAccountCard
              userId={userId}
              customer={customer}
              onReload={reload}
              listHref={listHref}
            />
          </div>
        </>
      )}
    </div>
  );
}
