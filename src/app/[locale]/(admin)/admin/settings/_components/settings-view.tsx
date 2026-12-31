"use client";

import { useAdminSettings } from "@/features/admin-settings/_hooks/use-admin-settings";
import { AccountProblem } from "../../../_components/account-problem";
import type { SettingsViewProps } from "../_types/settings-page.types";
import { SettingsForm } from "./settings-form";
import { SettingsHeader } from "./settings-header";
import { SettingsSkeleton } from "./settings-skeleton";

export function SettingsView(props: SettingsViewProps) {
  const { data, error, isPending, refetch } = useAdminSettings(props.userId);
  // Removed after a 401 or a 403, so the form goes away with it
  const settings = data?.data;

  async function reload() {
    const result = await refetch();
    return result.isSuccess ? result.data.data : undefined;
  }

  if (settings) {
    return <SettingsForm {...props} latest={settings} hasRefreshError={!!error} onReload={reload} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader />
      {isPending ? (
        <SettingsSkeleton />
      ) : (
        <AccountProblem
          namespace="Admin.Settings.Problems"
          status={error?.cause}
          onRetry={refetch}
        />
      )}
    </div>
  );
}
