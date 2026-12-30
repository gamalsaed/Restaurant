import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import type { PlaceOrderErrorProps } from "../_types/checkout.types";
import { getProblem, getRecoveryPage, PlaceOrderError } from "../_utils/place-order.utils";

const linkNames = {
  "/cart": "cart",
  "/account/profile": "profile",
  "/add-new-address": "address",
  "/sign-in": "signIn",
} as const;

export function PlaceOrderErrorAlert({ error, sentItems, lines }: PlaceOrderErrorProps) {
  const t = useTranslations("CheckoutPage.placeError");
  const problem = getProblem(error);
  const { itemIndex, minimumOrderAmount } = error instanceof PlaceOrderError ? error.details : {};
  const sentItem = itemIndex === undefined ? undefined : sentItems[itemIndex];
  const page = getRecoveryPage(problem);

  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertDescription className="min-w-0 text-[13px] wrap-anywhere">
        {t(`messages.${problem}`, {
          item: lines.find(({ id }) => id === sentItem?.id)?.name ?? t("unknownItem"),
          price: Number(minimumOrderAmount ?? 0),
        })}{" "}
        {page && (
          <Link href={page} className="font-bold">
            {t(`links.${linkNames[page]}`)}
          </Link>
        )}
      </AlertDescription>
    </Alert>
  );
}
