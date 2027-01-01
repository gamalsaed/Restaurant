import { createParser, type inferParserType } from "nuqs/server";
import type { z } from "zod";
import { activityFilterSchemas } from "@/shared/_schemas/admin-activity.schema";
import type { ActivityFilters, ActivityItem } from "@/shared/_types/admin-activity.types";

// The URL follows the API's own rules. A bad value counts as missing
const parseWith = <T extends string>(schema: z.ZodType<T>) =>
  createParser<T>({ parse: (value) => schema.safeParse(value).data ?? null, serialize: String });

export const activityUrlParsers = {
  staffId: parseWith(activityFilterSchemas.staffId),
  from: parseWith(activityFilterSchemas.from),
  to: parseWith(activityFilterSchemas.to),
  action: parseWith(activityFilterSchemas.action),
  entity: parseWith(activityFilterSchemas.entity),
};

export function toActivityFilters(url: inferParserType<typeof activityUrlParsers>): ActivityFilters {
  const { staffId, from, to, action, entity } = url;
  return {
    staffId: staffId ?? undefined,
    from: from ?? undefined,
    // The API refuses dates the wrong way around, only a link typed by hand can have them
    to: to && from && to < from ? undefined : (to ?? undefined),
    action: action ?? undefined,
    entity: entity ?? undefined,
  };
}

// Where the thing is now
export function getEntityHref({ entity, entityId }: ActivityItem) {
  if (entity === "SETTINGS") return "/admin/settings";
  if (entity === "CATEGORY") return "/admin/categories";
  if (entity === "STAFF") return "/admin/staff";
  if (entity === "COUPON") return "/admin/coupons";
  if (entity === "HOME") return "/admin/home";
  if (!entityId) return undefined;
  const id = encodeURIComponent(entityId);
  if (entity === "ORDER") return `/admin/orders/${id}`;
  if (entity === "CUSTOMER") return `/admin/customers/${id}`;
  return entity === "DRIVER" ? `/admin/delivery/${id}` : `/admin/menu/${id}`;
}
