import { z } from "zod";
import { accountVersionSchema } from "@/features/admin-customers/_schemas/admin-customers.schema";
import { recordIdSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { CouponType } from "@/generated/prisma/enums";
import { couponCodePattern, normalizeCouponCode } from "./coupon.schema";

// Money is whole pounds, like every price the staff type
const count = z.int().positive().max(1_000_000);
const day = z.iso.date().refine((value) => value >= "2000-01-01");

const terms = {
  type: z.enum(CouponType),
  // A percentage or an amount, by the type
  value: count,
  maxDiscount: count.nullable(),
  minimumOrder: count.nullable(),
  // Days at the restaurant, both included
  startsOn: day,
  endsOn: day,
  maxUses: count.nullable(),
  maxUsesPerCustomer: count.nullable(),
};

type Terms = z.output<z.ZodObject<typeof terms>>;

// The database checks the same
function checkTerms(data: Terms, context: z.RefinementCtx) {
  const refuse = (field: keyof Terms, message: string) =>
    context.addIssue({ code: "custom", path: [field], message });
  if (data.type === "PERCENT" && data.value > 100) refuse("value", "More than 100%");
  if (data.type === "FIXED" && data.maxDiscount !== null) refuse("maxDiscount", "Only for a percentage");
  if (data.endsOn < data.startsOn) refuse("endsOn", "Ends before it starts");
}

export const couponParamsSchema = z.object({ couponId: recordIdSchema });

export const createCouponSchema = z
  .strictObject({
    code: z.string().max(50).transform(normalizeCouponCode).pipe(z.string().regex(couponCodePattern)),
    ...terms,
  })
  .superRefine(checkTerms);

// The coupon as the staff member saw it, so newer changes aren't replaced
const expected = z.strictObject({ version: accountVersionSchema });

// Either all the terms, because they depend on each other, or on and off alone. Never the code
export const updateCouponSchema = z.union([
  z.strictObject({ ...terms, expected }).superRefine(checkTerms),
  z.strictObject({ isActive: z.boolean(), expected }),
]);
