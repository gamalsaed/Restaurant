import { z } from "zod";
import { type StaffRole, staffRoles } from "@/lib/permissions";
import { createStaffSchema } from "@/shared/_schemas/admin-staff.schema";
import type { StaffMember } from "@/shared/_types/admin-staff.types";

export type StaffFormValues = {
  name: string;
  email: string;
  phoneNumber: string;
  // Empty until one is chosen, so nobody gets a role by accident
  role: StaffRole | "";
};

export const staffFields = ["name", "email", "phoneNumber", "role"] as const;

export const getStaffFormValues = (opened?: StaffMember): StaffFormValues => ({
  name: opened?.name ?? "",
  email: opened?.email ?? "",
  phoneNumber: opened?.phoneNumber ?? "",
  role: opened?.role ?? "",
});

// For an opened account only what was changed, so an old value can't block the others
export function getChangedFields(values: StaffFormValues, opened?: StaffMember) {
  if (!opened) return [...staffFields];
  const saved = getStaffFormValues(opened);
  return staffFields.filter((field) => values[field].trim() !== saved[field]);
}

export const buildStaffFormSchema = (
  messages: Record<(typeof staffFields)[number], string>,
  opened?: StaffMember,
) =>
  z
    .object({
      name: z.string(),
      email: z.string(),
      phoneNumber: z.string(),
      role: z.enum(["", ...staffRoles]),
    })
    .superRefine((values, context) => {
      for (const field of getChangedFields(values, opened)) {
        if (createStaffSchema.shape[field].safeParse(values[field]).success) continue;
        context.addIssue({ code: "custom", path: [field], message: messages[field] });
      }
    });
