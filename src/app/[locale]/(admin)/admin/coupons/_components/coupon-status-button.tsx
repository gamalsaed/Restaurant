import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { AdminCoupon } from "@/shared/_types/admin-coupons.types";
import { ConfirmDialog } from "../../menu/_components/confirm-dialog";
import { useSaveCoupon } from "../_hooks/use-coupons";
import { getCouponProblem } from "../_services/coupons-client.service";

export function CouponStatusButton({ userId, coupon }: { userId: string; coupon: AdminCoupon }) {
  const t = useTranslations("Admin.Coupons");
  const { mutate, isPending } = useSaveCoupon(userId);
  const isSaving = useRef(false);
  // A copy from the moment it was opened. If the list loads again meanwhile, the question
  // can't turn into the opposite one under the finger
  const [opened, setOpened] = useState(coupon);
  const question = opened.isActive ? "disable" : "enable";
  const button = coupon.isActive ? "disable" : "enable";

  function save() {
    // Two quick clicks can both arrive before the window closes
    if (isSaving.current) return;
    isSaving.current = true;
    mutate(
      { opened, data: { isActive: !opened.isActive } },
      {
        onSuccess: ({ data }) => toast.success(t(`${question}.done`, { code: data.code })),
        onError: (error) => toast.error(t(`problems.${getCouponProblem(error)}`)),
        onSettled: () => {
          isSaving.current = false;
        },
      },
    );
  }

  return (
    <ConfirmDialog
      title={t(`${question}.title`, { code: opened.code })}
      text={t(`${question}.text`)}
      confirm={t(`${question}.confirm`)}
      cancel={t("cancel")}
      onConfirm={save}
      trigger={
        <Button
          variant="outline"
          className="min-w-0 px-3 text-xs lg:h-9"
          aria-label={t(`${button}.label`, { code: coupon.code })}
          loading={isPending}
          // Or the keyboard loses its place while it saves
          focusableWhenDisabled
          onClick={() => setOpened(coupon)}
        >
          {t(`${button}.button`)}
        </Button>
      }
    />
  );
}
