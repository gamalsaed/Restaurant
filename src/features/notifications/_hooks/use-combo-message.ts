import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useCallback } from "react";
import type { MissingComponent } from "@/shared/_types/admin-products.types";
import type { ComboNotification } from "@/shared/_types/notification.types";

// The words for a combo alert, the same in the list and in the message that pops up
export function useComboMessage() {
  const t = useTranslations("Notifications.combo");
  const isEnglish = useLocale() === "en";
  const format = useFormatter();

  return useCallback(
    ({ type, nameAr, nameEn, components, recovery, isCurrent }: ComboNotification) => {
      const getItemName = (item: Omit<MissingComponent, "reason">) => {
        const name = (isEnglish && item.nameEn) || item.nameAr;
        const choice = (isEnglish && item.variantNameEn) || item.variantNameAr;
        return `${name}${choice ? ` (${choice})` : ""}`;
      };
      const name = (isEnglish && nameEn) || nameAr;
      // An alert that is over tells what happened then, without asking for anything
      const state = isCurrent ? "now" : "over";
      const missing = components.map((item) => `${getItemName(item)}: ${t(`reasons.${item.reason}`)}`);
      const description = t(`${type}.description`, { name, state, items: format.list(missing) });
      const recovered =
        recovery && t(recovery.isBack ? "back" : "notMissing", { items: format.list(recovery.items.map(getItemName)) });
      return {
        title: t(`${type}.title`, { name, state }),
        description: recovered ? `${recovered} ${description}` : description,
      };
    },
    [t, isEnglish, format],
  );
}
