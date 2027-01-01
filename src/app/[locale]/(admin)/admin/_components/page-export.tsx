import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function PageExport({ kind, query }: { kind: "orders" | "customers"; query: string }) {
  const t = useTranslations("Admin.Tools");
  const locale = useLocale();
  const action = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => {
      const params = new URLSearchParams(query);
      params.set("locale", locale);
      params.set("kind", kind);
      const response = await fetch("/api/admin/reports/lists?" + params, { cache: "no-store" });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("text/csv")) {
        throw new Error(t(response.status === 413 ? "narrow" : "exportError"));
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = kind + ".csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    },
    onError: error => toast.error(error.message === t("narrow") ? t("narrow") : t("exportError")),
  });
  return <Button type="button" className="self-start" variant="outline" disabled={action.isPending}
    onClick={() => action.mutate()}>{t("exportPage")}</Button>;
}
