import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createAddress } from "../_actions/address.actions";
import type { AddressSchemaType } from "../_schema/address.schema";
import type { CreateAddressResult } from "../_types/address.types";

export function useCreateAddress() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations("AddressPage.saveErrors");

  const { mutate, isPending, error } = useMutation({
    mutationFn: async (values: AddressSchemaType) => {
      const { error } = await createAddress(values).catch(
        (): CreateAddressResult => ({ error: "server" }),
      );
      if (error) throw new Error(t(error));
    },
    onSuccess: () => {
      // Checkout shows the saved addresses, so it needs the new one
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
      router.push("/checkout");
    },
  });

  return { mutate, isPending, error: error?.message };
}
