import { z } from "zod";
import type { CouponType } from "@/generated/prisma/enums";
import { createCouponSchema } from "@/shared/_schemas/admin-coupons.schema";
import { toLatinDigits } from "@/shared/_schemas/admin-products.schema";
import type { AdminCoupon } from "@/shared/_types/admin-coupons.types";

type NumberField = "value" | "maxDiscount" | "minimumOrder" | "maxUses" | "maxUsesPerCustomer";

// Everything is text while it is typed. An empty number means there is none
export type CouponFormValues = Record<NumberField | "code" | "startsOn" | "endsOn", string> & {
  type: CouponType;
};

export const getCouponFormValues = (today: string, opened?: AdminCoupon): CouponFormValues => ({
  code: opened?.code ?? "",
  type: opened?.type ?? "PERCENT",
  value: String(opened?.value ?? ""),
  maxDiscount: String(opened?.maxDiscount ?? ""),
  minimumOrder: String(opened?.minimumOrder ?? ""),
  startsOn: opened?.startsOn ?? today,
  endsOn: opened?.endsOn ?? "",
  maxUses: String(opened?.maxUses ?? ""),
  maxUsesPerCustomer: String(opened?.maxUsesPerCustomer ?? ""),
});

// Anything but digits becomes NaN, which the schema refuses
function toNumber(text: string) {
  const digits = toLatinDigits(text.trim());
  if (!digits) return null;
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
}

export const toCouponData = ({ type, code, startsOn, endsOn, ...values }: CouponFormValues) => ({
  code,
  type,
  value: toNumber(values.value),
  // The field is hidden for a fixed amount, but it can still have text from before
  maxDiscount: type === "PERCENT" ? toNumber(values.maxDiscount) : null,
  minimumOrder: toNumber(values.minimumOrder),
  startsOn,
  endsOn,
  maxUses: toNumber(values.maxUses),
  maxUsesPerCustomer: toNumber(values.maxUsesPerCustomer),
});

// The API's own rules, with one message for each field
export const buildCouponFormSchema = (getMessage: (field: keyof CouponFormValues) => string) =>
  z.custom<CouponFormValues>().superRefine((values, context) => {
    const { error } = createCouponSchema.safeParse(toCouponData(values));
    for (const field of new Set(error?.issues.map(({ path }) => path[0] as keyof CouponFormValues))) {
      context.addIssue({ code: "custom", path: [field], message: getMessage(field) });
    }
  });
