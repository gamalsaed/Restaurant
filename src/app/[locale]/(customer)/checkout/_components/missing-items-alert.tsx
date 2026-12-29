import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { MissingItemsAlertProps } from "../_types/checkout.types";

// The cart page can't show these items either, so this is the only place to remove them
export function MissingItemsAlert({ count, onRemove }: MissingItemsAlertProps) {
  const t = useTranslations("CheckoutPage.missingItems");

  return (
    <Alert variant="warning">
      <TriangleAlert aria-hidden="true" />
      <AlertTitle>{t("title", { count })}</AlertTitle>
      <AlertDescription>
        <p>{t("description")}</p>
        <Button type="button" variant="outline" onClick={onRemove}>
          {t("remove")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
