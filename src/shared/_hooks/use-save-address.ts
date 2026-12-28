import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback, useRef } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { createAddress, updateAddress } from "../_actions/address.actions";
import type { AddressData } from "../_schemas/address.schema";
import type {
  AddressEditorProps,
  AddressSave,
  SaveAddressResult,
} from "../_types/address-editor.types";
import { returnPaths } from "../_utils/address-editor.utils";

export function useSaveAddress({ source, initialAddress }: AddressEditorProps): AddressSave {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations("AddressPage");
  // isPending arrives one render late, a fast double click would save twice
  const isBusy = useRef(false);

  const { mutate, isPending, isSuccess, error, reset: resetMutation } = useMutation({
    // Offline should fail right away. By default it waits, and could save after the customer cancels
    networkMode: "always",
    mutationFn: async (values: AddressData) => {
      const request = initialAddress
        ? updateAddress(initialAddress.id, values)
        : createAddress(values, source);
      const { error } = await request.catch((): SaveAddressResult => ({ error: "server" }));
      if (!error) return;

      const isFailedUpdate = error === "server" && initialAddress;
      throw new Error(t(`saveErrors.${isFailedUpdate ? "updateFailed" : error}`));
    },
    // Checkout loads the addresses again, so it never shows an old fee or old details
    onSuccess: () => queryClient.resetQueries({ queryKey: ["addresses"] }),
  });

  const reset = useCallback(() => {
    isBusy.current = false;
    resetMutation();
  }, [resetMutation]);

  function save(values: AddressData) {
    if (isBusy.current) return;
    isBusy.current = true;

    // These are skipped if the customer already left, so nobody is pulled to another page
    mutate(values, {
      onSuccess: () => {
        toast.success(t(initialAddress ? "saved.updated" : "saved.created"));
        router.push(returnPaths[source]);
      },
      onError: () => {
        isBusy.current = false;
      },
    });
  }

  // Stays busy after saving, until the next page opens
  return { save, isSaving: isPending || isSuccess, error: error?.message, reset };
}
