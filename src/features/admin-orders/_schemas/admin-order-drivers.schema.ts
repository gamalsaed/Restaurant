import { z } from "zod";
import { optionalReasonSchema } from "./admin-order-actions.schema";
import { recordIdSchema } from "./admin-order-details.schema";
import { isPageInRange, pageFields, pageTooLarge } from "./admin-orders.schema";

export const driverOptionsQuerySchema = z.object(pageFields).refine(isPageInRange, pageTooLarge);

// Strict, so a request that also sends a status or an admin id is refused, not quietly accepted
export const assignDriverSchema = z.strictObject({ driverId: recordIdSchema });

export const reassignDriverSchema = z.strictObject({
  driverId: recordIdSchema,
  // The failure the admin was looking at. If there is a newer one, they must look again
  expectedAttemptId: recordIdSchema,
});

export const replaceDriverSchema = z.strictObject({
  driverId: recordIdSchema,
  // The delivery the admin was looking at
  expectedAttemptId: recordIdSchema,
  // Sent to move every order still in the trip: all the deliveries the admin reviewed
  expectedTripAttemptIds: z.array(recordIdSchema).min(1).optional(),
  // Only admins see it
  reason: optionalReasonSchema,
});
