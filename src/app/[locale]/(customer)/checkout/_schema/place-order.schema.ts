import { z } from "zod";
import { OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import type { CouponPreviewResponse } from "@/shared/_types/coupon.types";
import type { PlaceOrderResponse } from "@/shared/_types/place-order.types";

const money = z.string().regex(/^\d+(\.\d+)?$/);

// An answer that doesn't look like this doesn't prove the order was saved
export const placeOrderResponseSchema: z.ZodType<PlaceOrderResponse> = z.object({
  success: z.literal(true),
  data: z.object({
    id: z.string().min(1),
    number: z.int().positive(),
    status: z.enum(OrderStatus),
    paymentMethod: z.enum(PaymentMethod),
    paymentStatus: z.enum(PaymentStatus),
    subtotal: money,
    couponCode: z.string().nullable(),
    discount: money,
    deliveryFee: money,
    total: money,
    createdAt: z.iso.datetime(),
    replayed: z.boolean(),
  }),
});

export const couponPreviewResponseSchema: z.ZodType<CouponPreviewResponse> = z.object({
  success: z.literal(true),
  data: z.object({ couponCode: z.string().min(1), subtotal: money, discount: money }),
});

export const placeOrderErrorSchema = z.object({
  code: z.string(),
  itemIndex: z.int().nonnegative().optional(),
  minimumOrderAmount: money.optional(),
});

const submissionSchema = z.object({
  submissionKey: z.uuid(),
  fingerprint: z.string().min(1),
  sentAt: z.number(),
  // Absent when idle, null when multiple requests have shared this key.
  pendingAttempt: z.uuid().nullable().optional(),
});

// An order that was sent and has no clear answer yet
export type Submission = z.infer<typeof submissionSchema>;

// It used to be only one, and it can still be saved like that
export const submissionsSchema = z.union([
  z.array(submissionSchema),
  submissionSchema.transform((submission) => [submission]),
]);
