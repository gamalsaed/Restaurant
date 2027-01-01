import type { ActivityFilters } from "../_types/admin-activity.types";

// Where the history is saved: the changes in the admin pages, the combos, and the orders
export type ActivitySource = "audit" | "combo" | "order";

// The ones that can have what is asked for. None when the action never happens to the entity.
// A combo is in two of them: its edits, and when it stopped or started
export function getActivitySources({ action, entity }: Pick<ActivityFilters, "action" | "entity">) {
  let sources: ActivitySource[] = ["audit", "combo", "order"];
  if (entity === "ORDER") sources = ["order"];
  else if (entity === "COMBO") sources = ["audit", "combo"];
  else if (entity) sources = ["audit"];
  if (!action) return sources;
  const source = action.startsWith("ORDER_") ? "order" : action.startsWith("COMBO_") ? "combo" : "audit";
  return sources.filter((name) => name === source);
}
