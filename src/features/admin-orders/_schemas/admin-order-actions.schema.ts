import { z } from "zod";

export const maxReasonLength = 500;

// Strict, so a request that also sends a status or an admin id is refused, not quietly accepted
export const acceptOrderSchema = z.strictObject({});

export const orderReasonSchema = z.strictObject({
  reason: z
    .string()
    .trim()
    .min(1)
    .max(maxReasonLength)
    // Postgres can't store a null character, or half of an emoji
    .refine((value) => !value.includes("\0") && value.isWellFormed(), "Invalid character"),
});
