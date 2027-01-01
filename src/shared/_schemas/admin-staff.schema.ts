import { z } from "zod";
import {
  accountVersionSchema,
  customerNameSchema,
} from "@/features/admin-customers/_schemas/admin-customers.schema";
import { createDriverSchema } from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import { recordIdSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { staffRoles } from "@/lib/permissions";

const { email, phoneNumber } = createDriverSchema.shape;

export const staffParamsSchema = z.object({ staffId: recordIdSchema });

// Strict, so a password can't be sent along. Staff choose their own
export const createStaffSchema = z.strictObject({
  name: customerNameSchema,
  email,
  phoneNumber,
  role: z.enum(staffRoles),
});

// The email can't be changed, the new password link goes to it
export const updateStaffSchema = z
  .strictObject({
    name: customerNameSchema.optional(),
    phoneNumber: phoneNumber.optional(),
    role: z.enum(staffRoles).optional(),
    isActive: z.boolean().optional(),
    // The account as the owner saw it, so newer changes aren't replaced
    expected: z.strictObject({ version: accountVersionSchema }),
  })
  // "expected" is always there, so one more is a change
  .refine((data) => Object.keys(data).length > 1, "Nothing to change");
