"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/shared/components/error-box";
import { deleteAddress } from "../_actions/address.actions";
import type { DeleteAddressButtonProps } from "../_types/address.types";

export function DeleteAddressButton({ id, label }: DeleteAddressButtonProps) {
  const t = useTranslations("AccountPage.addresses");
  const queryClient = useQueryClient();
  // The dialog goes away with its address when the list refreshes
  const { mutate, isPending, isError } = useMutation({
    mutationFn: async () => {
      const { error } = await deleteAddress(id);
      if (error) throw new Error(error);
    },
    // Checkout must not offer an address that is gone
    onSuccess: () => queryClient.resetQueries({ queryKey: ["addresses"] }),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={<Button variant="ghost" size="icon" aria-label={t("deleteOf", { label })} />}
      >
        <Trash2 aria-hidden="true" />
      </AlertDialogTrigger>

      <AlertDialogContent className="customer-theme">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("deleteOf", { label })}</AlertDialogTitle>
          <AlertDialogDescription>{t("deleteDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <ErrorBox error={isError ? t("deleteError") : undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            loading={isPending}
            disabled={isPending}
            onClick={() => mutate()}
          >
            {t("delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
