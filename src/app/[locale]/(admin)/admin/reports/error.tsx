"use client";

import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

// Inside the admin area, so the sidebar stays when a report fails
export default function ReportsError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("Admin.Reports.error");

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TriangleAlert aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle className="text-2xl leading-9">
            <h1>{t("title")}</h1>
          </EmptyTitle>
          <EmptyDescription>{t("description")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" onClick={() => retry()}>
            {t("retry")}
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}
