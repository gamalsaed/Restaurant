import type { z } from "zod";
import type { StaffRole } from "@/lib/permissions";
import type { createStaffSchema, updateStaffSchema } from "../_schemas/admin-staff.schema";

export type StaffMember = {
  id: string;
  name: string;
  email: string;
  // Old accounts can be without one
  phoneNumber: string | null;
  role: StaffRole;
  isActive: boolean;
  // Goes back with a change, so the server can tell if someone else changed the account since
  version: string;
};

export type CreateStaffData = z.output<typeof createStaffSchema>;
export type UpdateStaffData = z.output<typeof updateStaffSchema>;
export type StaffChanges = Omit<UpdateStaffData, "expected">;

export type StaffResponse = { success: true; data: StaffMember[] };
export type StaffMemberResponse = { success: true; data: StaffMember };
