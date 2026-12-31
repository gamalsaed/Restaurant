import { z } from "zod";
import { DeliveryFailureReason } from "@/generated/prisma/enums";
import { optionalReasonSchema } from "@/features/admin-orders/_schemas/admin-order-actions.schema";
import { recordIdSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import {
  isPageInRange,
  pageFields,
  pageTooLarge,
} from "@/features/admin-orders/_schemas/admin-orders.schema";

// DeliveryAttempt.id, so a request from before the order moved to another driver can't match the new one
export const driverOrderParamsSchema = z.object({ attemptId: recordIdSchema });

// The driver has to say the full amount was collected, there is no other way to deliver
export const deliverySuccessSchema = z.strictObject({ cashCollected: z.literal(true) });

export const deliveryFailureSchema = z
  .strictObject({ reason: z.enum(DeliveryFailureReason), note: optionalReasonSchema })
  .refine(({ reason, note }) => reason !== "OTHER" || !!note, {
    path: ["note"],
    message: "Explain the reason",
  });

export const driverHistoryQuerySchema = z
  .object({
    page: pageFields.page,
    limit: pageFields.limit,
    outcome: z.enum(["delivered", "failed"]).default("delivered"),
  })
  .refine(isPageInRange, pageTooLarge);
