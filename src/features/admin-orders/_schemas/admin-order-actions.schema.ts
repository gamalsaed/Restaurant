import { z } from "zod";

export const maxReasonLength = 500;

// Strict, so a request that also sends a status or an admin id is refused, not quietly accepted
export const acceptOrderSchema = z.strictObject({});

// Postgres can't store a null character, or half of an emoji
const isStorable = (value: string) => !value.includes("\0") && value.isWellFormed();

const reasonText = z
  .string()
  .trim()
  .max(maxReasonLength)
  .refine(isStorable, "Invalid character");

export const orderReasonSchema = z.strictObject({ reason: reasonText.min(1) });

// The same rules, for a reason that may be left out or left empty
export const optionalReasonSchema = reasonText.optional();
