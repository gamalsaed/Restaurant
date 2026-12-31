"use client";

import { useMutation } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";

export function SignOutButton() {
  const t = useTranslations("Admin.Header");
  const router = useRouter();

  const { mutate: signOut, isPending } = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      router.push("/sign-in");
      router.refresh();
    },
    onError: () => toast.error(t("signOutError")),
  });

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={t("signOut")}
      title={t("signOut")}
      loading={isPending}
      disabled={isPending}
      onClick={() => signOut()}
    >
      <LogOut aria-hidden="true" className="rtl:-scale-x-100" />
    </Button>
  );
}
