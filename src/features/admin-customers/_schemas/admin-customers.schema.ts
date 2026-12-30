import { z } from "zod";
import {
  isPageInRange,
  pageFields,
  pageTooLarge,
} from "@/features/admin-orders/_schemas/admin-orders.schema";
import { recordIdSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { customerContactSchema } from "@/shared/_schemas/checkout.schema";
import type { CustomerProfile } from "../_types/admin-customers.types";
import { getProfileChanges } from "../_utils/customer.utils";

export const accountStatuses = ["ACTIVE", "SUSPENDED", "ARCHIVED"] as const;

export const maxSuspensionReasonLength = 500;

export const adminCustomersQuerySchema = z
  .object({
    ...pageFields,
    // Without it, active and suspended are listed. Archived ones only when asked for
    status: z.enum(accountStatuses).optional(),
  })
  .refine(isPageInRange, pageTooLarge);

// User.id, not the number people see
export const adminCustomerParamsSchema = z.object({ customerId: recordIdSchema });

// One customer's orders come 5 at a time
export const adminCustomerOrdersQuerySchema = z
  .object({ page: pageFields.page, limit: pageFields.limit.unwrap().default(5) })
  .refine(isPageInRange, pageTooLarge);

// The same name and phone rules as sign-up, the profile page and checkout
const { name, phoneNumber } = customerContactSchema.shape;

// A name has no line breaks or hidden control characters, and PostgreSQL can't save some of them
export const customerNameSchema = name.refine(
  (value) => value.isWellFormed() && !/\p{Cc}/u.test(value),
);

// A value as it is saved now. Old accounts may not follow today's rules
const savedText = z.string().refine((value) => !value.includes("\0"));

// Strict, so a request that also sends a role or an email is refused
export const updateAdminCustomerSchema = z
  .strictObject({
    name: customerNameSchema.optional(),
    // Can be changed but never removed
    phoneNumber: phoneNumber.optional(),
    // What the admin saw when they opened the form, so newer changes aren't replaced
    expected: z.strictObject({ name: savedText, phoneNumber: savedText.nullable() }),
  })
  .refine(
    (data) => data.name !== undefined || data.phoneNumber !== undefined,
    "Nothing to change",
  );

const suspensionReason = z
  .string()
  .trim()
  .min(1)
  .max(maxSuspensionReasonLength)
  // Line breaks and tabs are fine, other control characters and half an emoji aren't
  .refine((value) => value.isWellFormed() && !/[^\P{Cc}\n\r\t]/u.test(value));

// The suspension form in the dialog
export const suspensionFormSchema = z.object({ reason: suspensionReason });

// updatedAt the way toISOString writes it, so it can be compared as text
export const accountVersionSchema = z.iso.datetime({ precision: 3 });

// What the admin reviewed before confirming. The action is refused if any of it is different now
const expectedAccountSchema = z.strictObject({
  version: accountVersionSchema,
  status: z.enum(accountStatuses),
  // A temporary ban can end without the row changing, and an archived account still reads "ARCHIVED"
  isSuspended: z.boolean(),
});

export const suspendCustomerSchema = z.strictObject({
  reason: suspensionReason,
  expected: expectedAccountSchema,
});

// Reactivate, archive and restore. Strict, so a new status or a date can't be sent along
export const accountActionSchema = z.strictObject({ expected: expectedAccountSchema });

type ProfileMessages = {
  nameTooShort: string;
  invalidName: string;
  phoneInvalid: string;
  phoneRequired: string;
};

// The edit form. Only what was changed is checked, so an old value can't block the other field
export const buildCustomerFormSchema = (opened: CustomerProfile, messages: ProfileMessages) =>
  z.object({ name: z.string(), phoneNumber: z.string() }).superRefine((values, context) => {
    const changes = getProfileChanges(values, opened);

    if (changes.name !== undefined && !customerNameSchema.safeParse(changes.name).success) {
      const message = changes.name.length < 3 ? messages.nameTooShort : messages.invalidName;
      context.addIssue({ code: "custom", path: ["name"], message });
    }
    if (changes.phoneNumber !== undefined && !phoneNumber.safeParse(changes.phoneNumber).success) {
      const message = changes.phoneNumber ? messages.phoneInvalid : messages.phoneRequired;
      context.addIssue({ code: "custom", path: ["phoneNumber"], message });
    }
  });
