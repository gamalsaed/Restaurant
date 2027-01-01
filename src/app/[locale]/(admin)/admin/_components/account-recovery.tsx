"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { getPathname } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";

export function AccountRecovery({ email }: { email: string }) {
  const t = useTranslations("Admin.Tools");
  const locale = useLocale();
  const action = useMutation({
    retry: false,
    networkMode: "always",
    mutationFn: async () => {
      const { error } = await authClient.requestPasswordReset({
        email,
        redirectTo: getPathname({ href: "/reset-password", locale }),
      });
      if (error) throw new Error("Reset request failed");
    },
  });
  if (!email || /\.(invalid|example|test|local)$/i.test(email)) return null;
  return (
    <div className="max-w-full">
      <Button variant="outline" className="h-auto min-h-11 whitespace-normal" type="button"
        disabled={action.isPending || action.isSuccess}
        onClick={() => { if (window.confirm(t("confirmReset", { email }))) action.mutate(); }}>
        {t("reset")}
      </Button>
      {action.isSuccess && <p role="status">{t("requested")}</p>}
      {action.isError && <p role="alert">{t("resetError")}</p>}
    </div>
  );
}
