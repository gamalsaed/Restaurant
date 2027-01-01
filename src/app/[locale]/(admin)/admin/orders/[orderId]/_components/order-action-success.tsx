import { Check, ChevronLeft, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { OrderActionSuccessProps } from "../_types/order-actions.types";
import { ltr } from "./order-details-header";

const variants = {
  reject: "destructive",
  cancel: "destructive",
  "close-failure": "warning",
  assign: "success",
  reassign: "success",
  "replace-driver": "success",
} as const;

// Takes the form's place in the same dialog, only after the server said it was saved
export function OrderActionSuccess(props: OrderActionSuccessProps) {
  const { action, result, isOutdated, backHref } = props;
  const isAssigned = "driverName" in props;
  const count = "movedCount" in props ? (props.movedCount ?? 1) : 1;
  const t = useTranslations("Admin.Orders.Details.Actions");
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The button that had the focus is gone, and this way screen readers read the result
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div>
        <AlertDialogTitle
          ref={titleRef}
          tabIndex={-1}
          className="text-xl leading-8 outline-none md:text-[22px]"
        >
          {t(`dialogs.${action}.done`)}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {t.rich("orderNumber", { number: String(result.number), ltr })}
        </AlertDialogDescription>
      </div>

      <Alert variant={variants[action]} role="note">
        {isAssigned ? <Check aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
        <AlertTitle>
          {t(count > 1 ? "dialogs.replace-driver.doneNoteOrders" : `dialogs.${action}.doneNote`)}
        </AlertTitle>
        <AlertDescription className="wrap-anywhere">
          {!isAssigned
            ? t("savedReason", { reason: props.reason })
            : count > 1
              ? t("dialogs.replace-driver.savedOrders", { count, name: props.driverName })
              : t(`dialogs.${props.action}.savedDriver`, { name: props.driverName })}
        </AlertDescription>
      </Alert>

      {isOutdated && <p className="text-[13px] text-muted-foreground">{t("savedNotRefreshed")}</p>}

      <div className="flex flex-wrap gap-3">
        <Link href={backHref} className={cn(buttonVariants({ variant: "outline" }))}>
          <ChevronLeft aria-hidden="true" />
          {t("backToOrders")}
        </Link>
        <AlertDialogCancel variant="ghost">{t("stay")}</AlertDialogCancel>
      </div>
    </div>
  );
}
