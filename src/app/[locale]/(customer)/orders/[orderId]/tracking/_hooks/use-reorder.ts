import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useContext, useRef } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import { reorder } from "../_actions/reorder.actions";
import type { ReorderResult } from "../_types/reorder.types";

export function useReorder(orderId: string) {
  const t = useTranslations("OrderTrackingPage.reorder");
  const isEnglish = useLocale() === "en";
  const router = useRouter();
  const { addItem, isLoaded } = useContext(CartContext);
  // isPending arrives one render late, a fast double click would add everything twice
  const isBusy = useRef(false);

  const { mutate, isPending } = useMutation({
    // Offline should fail right away, not fill the cart later
    networkMode: "always",
    mutationFn: () => reorder(orderId).catch((): ReorderResult => ({ error: "failed" })),
  });

  function start() {
    if (isBusy.current) return;
    isBusy.current = true;

    // Skipped if the customer already left, so nobody is pulled to the cart
    mutate(undefined, {
      onSuccess: (result) => {
        if (result.error !== null) {
          toast.error(t(result.error));
          return;
        }
        if (result.items.length === 0) {
          toast.error(t("unavailable"));
          return;
        }

        result.items.forEach((item) => addItem(item));
        if (result.unavailable.length > 0) {
          const names = result.unavailable.map(({ nameAr, nameEn }) => (isEnglish && nameEn) || nameAr);
          toast.warning(t("partial", { names: [...new Set(names)].join(isEnglish ? ", " : "، ") }));
        }
        router.push("/cart");
      },
      onSettled: () => {
        isBusy.current = false;
      },
    });
  }

  return { start, isPending, isLoaded };
}
