import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { QuantityInputProps } from "../products/_types/product.types";

export function QuantityInput({
  quantity,
  onQuantityChange,
  canIncrease = true,
}: QuantityInputProps) {
  const t = useTranslations("ProductPage");

  return (
    // The design keeps minus on the left and plus on the right in both languages
    <div role="group" aria-label={t("quantity")} dir="ltr" className="flex items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label={t("decrease")}
        disabled={quantity === 1}
        onClick={() => onQuantityChange(quantity - 1)}
      >
        <Minus aria-hidden="true" />
      </Button>
      <span aria-live="polite" className="min-w-6 text-center text-base font-bold">
        {quantity}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t("increase")}
        disabled={!canIncrease}
        onClick={() => onQuantityChange(quantity + 1)}
      >
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );
}
