"use client";

import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountProblem } from "../../../_components/account-problem";
import { useHome } from "../_hooks/use-home";
import type { HomeViewProps } from "../_types/home-form.types";
import { HomeForm } from "./home-form";

export function HomeView(props: HomeViewProps) {
  const t = useTranslations("Admin.Home");
  const { data, error, isPending, refetch } = useHome(props.userId);

  async function reload() {
    const result = await refetch();
    return result.isSuccess ? result.data.data : undefined;
  }

  // Removed after a 401 or a 403, so the form goes away with it
  if (data) return <HomeForm {...props} latest={data.data} hasRefreshError={!!error} onReload={reload} />;
  if (!isPending) {
    return <AccountProblem namespace="Admin.Home.Problems" status={error?.cause} onRetry={refetch} />;
  }
  return (
    <div role="status">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="h-192 rounded-xl" />
    </div>
  );
}
