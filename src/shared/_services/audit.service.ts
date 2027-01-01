import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { activityFields, type ActivityField } from "../_schemas/admin-activity.schema";
import type { ActivityChange, ActivityValues, AuditActor, NewAuditEvent } from "../_types/admin-activity.types";

const toChange = (field: ActivityField, change: Omit<ActivityChange, "field">): ActivityChange =>
  activityFields[field] === "hidden" ? { field, from: null, to: null } : { field, ...change };

// What is different now. Private fields are compared too, but their values never leave this function.
// Without a "before" it's something new, so only what it starts with counts
export function getChanges(before: ActivityValues | null, after: ActivityValues, item?: ActivityChange["item"]) {
  return (Object.keys(after) as ActivityField[]).flatMap((field) => {
    const from = before?.[field] ?? null;
    const to = after[field] ?? null;
    if (from === to || (!before && activityFields[field] === "hidden")) return [];
    return [toChange(field, { ...(item && { item }), from, to })];
  });
}

// Call it in the transaction of the change itself: either both are saved or none
export async function saveAuditEvent(
  tx: Prisma.TransactionClient,
  actor: AuditActor,
  { action, entity, id, name, changes }: NewAuditEvent,
) {
  if (changes?.length === 0) return;
  await tx.auditEvent.create({
    data: {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      entity,
      entityId: id,
      entityName: name,
      changes,
    },
  });
}
