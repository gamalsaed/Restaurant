import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CheckoutCoupon } from "../_types/checkout.types";
import { getProblem } from "../_utils/place-order.utils";
import { PlaceOrderErrorAlert } from "./place-order-error";

type CouponCardProps = { coupon: CheckoutCoupon; isDisabled: boolean };

// Inside the checkout form, so nothing here may submit it
export function CouponCard({ coupon, isDisabled }: CouponCardProps) {
  const t = useTranslations("CheckoutPage.coupon");
  const tSummary = useTranslations("CheckoutPage.summary");
  const tError = useTranslations("ErrorPage");
  const [text, setText] = useState("");
  const { code, discount, isLoading, error, apply, remove, onRetry } = coupon;

  function submit() {
    if (!text.trim() || isDisabled) return;
    apply(text);
    setText("");
  }

  return (
    <Card className="gap-3.5 p-4 md:p-5.5">
      <h2 className="text-[21px] leading-7.5 font-black">{t("title")}</h2>
      {code ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="min-w-0 wrap-anywhere">
            <bdi className="font-bold">{code}</bdi>{" "}
            <span className="text-sm text-muted-foreground">
              {isLoading
                ? t("checking")
                : discount && t("applied", { price: tSummary("price", { price: Number(discount) }) })}
            </span>
          </p>
          <Button type="button" variant="outline" disabled={isDisabled} onClick={remove}>
            {t("remove")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="couponCode">{t("label")}</Label>
          <div className="flex gap-2">
            <Input
              inputSize="lg"
              id="couponCode"
              dir="ltr"
              className="rtl:text-right"
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                // Enter would send the order
                event.preventDefault();
                submit();
              }}
              maxLength={50}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              readOnly={isDisabled}
            />
            <Button
              type="button"
              variant="outline"
              className="h-12 shrink-0"
              disabled={isDisabled || !text.trim()}
              onClick={submit}
            >
              {t("apply")}
            </Button>
          </div>
        </div>
      )}
      {error && (
        <div className="flex flex-col items-start gap-2">
          <PlaceOrderErrorAlert error={error} sentItems={[]} lines={[]} />
          {getProblem(error) === "couponFailed" && (
            <Button type="button" variant="outline" disabled={isDisabled} onClick={onRetry}>
              {tError("retry")}
            </Button>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("hint")}</p>
    </Card>
  );
}
