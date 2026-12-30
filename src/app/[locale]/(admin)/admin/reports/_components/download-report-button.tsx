"use client";

import { Download } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ReportQuery } from "@/shared/_types/admin-report.types";
import { getReportSearch } from "../_utils/reports.utils";

// Not a plain link: the browser would save an error answer or fail without a word
export function DownloadReportButton(query: ReportQuery) {
  const t = useTranslations("Admin.Reports.Export");
  const locale = useLocale();
  const [isLoading, setIsLoading] = useState(false);

  async function download() {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/admin/reports/export${getReportSearch(query)}&locale=${locale}`);
      if (!response.ok) {
        toast.error(t(response.status === 401 || response.status === 403 ? "noAccess" : "failed"));
        return;
      }
      const name = /filename="(.+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
      const url = URL.createObjectURL(await response.blob());
      const link = Object.assign(document.createElement("a"), { href: url, download: name ?? "sales-report.csv" });
      link.click();
      // Some browsers still read the file after the click
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error(t("failed"));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Button type="button" loading={isLoading} onClick={download}>
      <Download aria-hidden="true" />
      {t("download")}
    </Button>
  );
}
