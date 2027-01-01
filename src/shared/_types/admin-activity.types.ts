import type { z } from "zod";
import type { AuditAction, AuditEntity } from "@/generated/prisma/enums";
import type { Role } from "@/lib/permissions";
import type {
  ActivityField,
  activityActions,
  activityChangeSchema,
  activityEntities,
  activityQuerySchema,
} from "../_schemas/admin-activity.schema";

// Who does the change. From requireAdminMutation, never from the request
export type AuditActor = { id: string; name: string; role: Role };

export type ActivityValue = string | number | boolean | null;
export type ActivityValues = Partial<Record<ActivityField, ActivityValue>>;
export type ActivityChange = z.output<typeof activityChangeSchema>;

export type NewAuditEvent = {
  action: AuditAction;
  entity: AuditEntity;
  // Null when it's about all of them
  id: string | null;
  name: string | null;
  // An empty list means nothing really changed, so nothing is saved
  changes?: ActivityChange[];
};

export type ActivityEntity = (typeof activityEntities)[number];
export type ActivityFilterAction = (typeof activityActions)[number];
// The first two are only filters
export type ActivityAction =
  | Exclude<ActivityFilterAction, "PRICE_CHANGED" | "DISCOUNT_CHANGED">
  | "ORDER_ASSIGNMENT_CANCELLED";

export type ActivityQuery = z.output<typeof activityQuerySchema>;
export type ActivityFilters = Omit<ActivityQuery, "cursor">;

export type ActivityItem = {
  id: string;
  createdAt: string;
  action: ActivityAction;
  entity: ActivityEntity;
  entityId: string | null;
  entityName: string | null;
  // The role they had then. Orders and combos don't save it.
  // Null when nobody did it, or the account is deleted
  actor: { name: string; role: string | null } | null;
  isAutomatic: boolean;
  changes: ActivityChange[];
};

export type ActivityPage = { items: ActivityItem[]; nextCursor: string | null };
export type ActivityResponse = { success: true; data: ActivityPage };
