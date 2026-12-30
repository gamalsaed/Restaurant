import { z } from "zod";
import {
  accountStatuses,
  accountVersionSchema,
  adminCustomerOrdersQuerySchema,
  customerNameSchema,
} from "@/features/admin-customers/_schemas/admin-customers.schema";
import {
  isPageInRange,
  pageFields,
  pageTooLarge,
} from "@/features/admin-orders/_schemas/admin-orders.schema";
import { recordIdSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { customerContactSchema } from "@/shared/_schemas/checkout.schema";

export const adminDriversQuerySchema = z
  .object({
    ...pageFields,
    // Without it, active and suspended are listed. Archived ones only when asked for
    status: z.enum(accountStatuses).optional(),
  })
  .refine(isPageInRange, pageTooLarge);

// User.id (DriverProfile.userId), not the DRV number people see
export const adminDriverParamsSchema = z.object({ driverId: recordIdSchema });

// Delivery history pages work like a customer's orders, 5 at a time
export const adminDriverHistoryQuerySchema = adminCustomerOrdersQuerySchema;

// Better Auth's username plugin defaults, so the driver can sign in with it.
// Keep them the same as username() in lib/auth.ts
const username = z
  .string()
  .trim()
  .min(3)
  .max(30)
  .regex(/^[a-zA-Z0-9_.]+$/);

// Strict, so a request that also sends a role or a status is refused
export const createDriverSchema = z.strictObject({
  name: customerNameSchema,
  username,
  // Saved in lower case, the way Better Auth looks it up
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  phoneNumber: customerContactSchema.shape.phoneNumber,
  // The same limits as emailAndPassword in lib/auth.ts
  password: z.string().min(8).max(128),
});

// Only these two can be changed. Strict, so a request that also sends an email or a role is refused
export const updateDriverSchema = z
  .strictObject({
    name: customerNameSchema.optional(),
    // Can be changed but never removed
    phoneNumber: customerContactSchema.shape.phoneNumber.optional(),
    // The account as the admin saw it, so newer changes aren't replaced
    expected: z.strictObject({ version: accountVersionSchema }),
  })
  .refine(
    (data) => data.name !== undefined || data.phoneNumber !== undefined,
    "Nothing to change",
  );

// The switch, and the profile's updatedAt as the admin saw it
export const driverAvailabilitySchema = z.strictObject({
  isAvailable: z.boolean(),
  expected: z.strictObject({ availabilityVersion: accountVersionSchema }),
});

type DriverFormMessages = {
  invalidName: string;
  invalidUsername: string;
  invalidEmail: string;
  invalidPhone: string;
  invalidPassword: string;
  passwordMismatch: string;
};

// The create form. All checks run together, so every wrong field shows its message at once
export const buildDriverFormSchema = (messages: DriverFormMessages) =>
  z
    .object({
      name: z.string(),
      username: z.string(),
      email: z.string(),
      phoneNumber: z.string(),
      password: z.string(),
      confirmPassword: z.string(),
    })
    .superRefine((values, context) => {
      const checks = [
        ["name", messages.invalidName],
        ["username", messages.invalidUsername],
        ["email", messages.invalidEmail],
        ["phoneNumber", messages.invalidPhone],
        ["password", messages.invalidPassword],
      ] as const;
      for (const [field, message] of checks) {
        if (createDriverSchema.shape[field].safeParse(values[field]).success) continue;
        context.addIssue({ code: "custom", path: [field], message });
      }
      if (!values.confirmPassword || values.confirmPassword !== values.password) {
        context.addIssue({
          code: "custom",
          path: ["confirmPassword"],
          message: messages.passwordMismatch,
        });
      }
    });
