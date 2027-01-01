import { z } from "zod";
import { optionalReasonSchema } from "./admin-order-actions.schema";
import { recordIdSchema } from "./admin-order-details.schema";

export const deliveryTripParamsSchema = z.object({ tripId: recordIdSchema });

export const dispatchTripSchema = z.strictObject({
  expectedAttemptIds: z.array(recordIdSchema).min(1),
});

export const withdrawAssignmentSchema = z.strictObject({
  expectedAttemptId: recordIdSchema,
  expectedTripId: recordIdSchema,
  // Only admins see it
  reason: optionalReasonSchema,
});
