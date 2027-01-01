import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import { ErrorBox } from "@/shared/components/error-box";

export function SignOutDialog() {
  const t = useTranslations("Driver.signOut");
  const router = useRouter();
  const queryClient = useQueryClient();

  const { mutate: signOut, isPending, error } = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      // Customers' phones and addresses shouldn't stay on a phone that others may use
      queryClient.clear();
      router.push("/sign-in");
      router.refresh();
    },
  });

  return (
    <AlertDialog>
      {/* Looks like the items above it */}
      <AlertDialogTrigger className="group/item flex min-h-16 w-full cursor-pointer items-center gap-2.5 rounded-lg border bg-card px-3 py-2.5 text-start text-sm outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <ItemMedia variant="icon" className="text-primary">
          <LogOut aria-hidden="true" className="size-5 rtl:-scale-x-100" />
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="font-bold">{t("button")}</ItemTitle>
          <ItemDescription>{t("hint")}</ItemDescription>
        </ItemContent>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <div>
          <AlertDialogTitle className="text-xl leading-8">{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </div>
        <ErrorBox error={error ? t("error") : null} />
        <div className="flex flex-col gap-2.5">
          <Button
            variant="outline"
            className="border-transparent bg-error-surface text-primary"
            loading={isPending}
            focusableWhenDisabled
            onClick={() => signOut()}
          >
            {t("confirm")}
          </Button>
          <AlertDialogCancel disabled={isPending}>{t("stay")}</AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
