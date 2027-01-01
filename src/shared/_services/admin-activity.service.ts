import "server-only";

import { z } from "zod";
import { getDriverCode } from "@/app/[locale]/(admin)/admin/orders/[orderId]/_utils/driver-dialog.utils";
import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { activityChangeSchema, activityFields } from "../_schemas/admin-activity.schema";
import type {
  ActivityChange,
  ActivityFilterAction,
  ActivityItem,
  ActivityPage,
  ActivityQuery,
} from "../_types/admin-activity.types";
import { type ActivitySource, getActivitySources } from "../_utils/admin-activity.utils";
import { startOfDay } from "./admin-report.service";

const pageSize = 30;
const automaticActions = ["COMBO_STOPPED", "COMBO_PARTLY_RECOVERED", "COMBO_READY"];

type ActivityRow = Omit<ActivityItem, "actor" | "isAutomatic" | "changes"> & {
  actorName: string | null;
  actorRole: string | null;
  driverNumber: number | null;
  changes: unknown;
};

const changesSchema = z.array(z.unknown());
const missingItemsSchema = z.array(z.object({ nameAr: z.string(), variantNameAr: z.string().nullable() }));

const joinAnd = (conditions: Prisma.Sql[]) => Prisma.join(conditions, " AND ");

function getAuditFilter(action: ActivityFilterAction) {
  // A new product has a first price, nobody changed it
  if (action === "PRICE_CHANGED") {
    return Prisma.sql`(e."action" <> 'CREATED' AND e."changes" @> '[{"field": "price"}]'::jsonb)`;
  }
  if (action === "DISCOUNT_CHANGED") {
    return Prisma.sql`(e."changes" @> '[{"field": "discountPercent"}]'::jsonb
      OR e."changes" @> '[{"field": "discountStartsAt"}]'::jsonb
      OR e."changes" @> '[{"field": "discountEndsAt"}]'::jsonb)`;
  }
  return Prisma.sql`e."action" = ${action}::"AuditAction"`;
}

function getOrderFilter(action: ActivityFilterAction) {
  // Changing the driver on the way is saved like trying again after a failure, only the status before it is different
  if (action === "ORDER_DRIVER_CHANGED") {
    return Prisma.sql`(e."action" = 'REASSIGNED' AND e."fromStatus" = 'OUT_FOR_DELIVERY')`;
  }
  if (action === "ORDER_REASSIGNED") {
    return Prisma.sql`(e."action" = 'REASSIGNED' AND e."fromStatus" IS DISTINCT FROM 'OUT_FOR_DELIVERY')`;
  }
  return Prisma.sql`e."action" = ${action.slice("ORDER_".length)}::"OrderAction"`;
}

// The same columns from each table. Each one brings a page of its own at most, so the index does the work
function getSourceQuery(source: ActivitySource, query: ActivityQuery, timeZone: string) {
  const { staffId, from, to, action, entity, cursor } = query;
  const key = Prisma.sql`(${`${source}:`}::text || e."id") COLLATE "C"`;
  const conditions = [Prisma.sql`TRUE`];
  if (staffId) conditions.push(Prisma.sql`e."actorId" = ${staffId}`);
  if (from) conditions.push(Prisma.sql`e."createdAt" >= ${startOfDay(from, 0, timeZone)}`);
  if (to) conditions.push(Prisma.sql`e."createdAt" < ${startOfDay(to, 1, timeZone)}`);
  if (cursor) {
    const separator = cursor.indexOf("_");
    const time = Prisma.sql`(${cursor.slice(0, separator)}::timestamptz AT TIME ZONE 'UTC')`;
    // By time alone first, that part can use the index
    conditions.push(
      Prisma.sql`e."createdAt" <= ${time}`,
      Prisma.sql`(e."createdAt" < ${time} OR ${key} < ${cursor.slice(separator + 1)}::text)`,
    );
  }

  const end = (more: Prisma.Sql[]) =>
    Prisma.sql`WHERE ${joinAnd([...conditions, ...more])} ORDER BY e."createdAt" DESC, ${key} DESC LIMIT ${pageSize + 1}::int`;
  const order = Prisma.sql`${key} AS "id", e."createdAt"`;

  if (source === "audit") {
    return Prisma.sql`(
      SELECT ${order}, e."action"::text AS "action", e."entity"::text AS "entity", e."entityId", e."entityName",
        e."actorName", e."actorRole", NULL::int AS "driverNumber", e."changes"
      FROM "AuditEvent" e
      ${end([
        ...(entity ? [Prisma.sql`e."entity" = ${entity}::"AuditEntity"`] : []),
        ...(action ? [getAuditFilter(action)] : []),
      ])})`;
  }
  // These two don't save who it was, so it is the account's name of now. A driver is only their number
  const actor = Prisma.sql`u."name" AS "actorName", NULL::text AS "actorRole", d."number" AS "driverNumber"`;
  const joinActor = Prisma.sql`LEFT JOIN "user" u ON u."id" = e."actorId"
      LEFT JOIN "DriverProfile" d ON d."userId" = u."id" AND u."role" = 'driver'`;
  if (source === "combo") {
    return Prisma.sql`(
      SELECT ${order}, 'COMBO_' || e."action"::text AS "action", 'COMBO' AS "entity", e."comboId" AS "entityId",
        p."nameAr" AS "entityName", ${actor}, e."components" AS "changes"
      FROM "ComboEvent" e JOIN "Product" p ON p."id" = e."comboId" ${joinActor}
      ${end(action ? [Prisma.sql`e."action" = ${action.slice("COMBO_".length)}::"ComboAction"`] : [])})`;
  }
  return Prisma.sql`(
      SELECT ${order},
        CASE WHEN e."action" = 'REASSIGNED' AND e."fromStatus" = 'OUT_FOR_DELIVERY' THEN 'ORDER_DRIVER_CHANGED'
          ELSE 'ORDER_' || e."action"::text END AS "action",
        'ORDER' AS "entity", e."orderId" AS "entityId", '#' || o."number" AS "entityName", ${actor},
        jsonb_build_array(jsonb_build_object('field', 'orderStatus', 'from', e."fromStatus", 'to', e."toStatus")) AS "changes"
      FROM "OrderEvent" e JOIN "Order" o ON o."id" = e."orderId" ${joinActor}
      ${end([
        // The customer made it, not the staff
        Prisma.sql`e."action" <> 'CREATED'`,
        ...(action ? [getOrderFilter(action)] : []),
      ])})`;
}

// Only the known fields get out, whatever is in the column
function getChanges({ id, changes }: ActivityRow): ActivityChange[] {
  if (id.startsWith("combo:")) {
    const items = missingItemsSchema.safeParse(changes).data ?? [];
    if (items.length === 0) return [];
    const names = items.map(({ nameAr, variantNameAr }) => (variantNameAr ? `${nameAr} (${variantNameAr})` : nameAr));
    return [{ field: "missingItems", from: null, to: names.join("، ") }];
  }
  return (changesSchema.safeParse(changes).data ?? []).flatMap((change) => {
    const { data } = activityChangeSchema.safeParse(change);
    if (!data) return [];
    if (activityFields[data.field] === "hidden") return [{ ...data, from: null, to: null }];
    // A new driver for the same order leaves its status as it was
    return data.from === data.to ? [] : [data];
  });
}

function toActivityItem(row: ActivityRow): ActivityItem {
  const { actorName, actorRole, driverNumber, ...item } = row;
  const name = driverNumber === null ? actorName : getDriverCode(driverNumber);
  return {
    ...item,
    actor: name === null ? null : { name, role: actorRole },
    isAutomatic: automaticActions.includes(item.action),
    changes: getChanges(row),
  };
}

// Newest first. Check requireAdmin("activity.view") before calling it
export async function getActivity(query: ActivityQuery, timeZone: string): Promise<ActivityPage> {
  const sources = getActivitySources(query);
  if (sources.length === 0) return { items: [], nextCursor: null };

  const rows = await prisma.$queryRaw<ActivityRow[]>`
    SELECT "id", to_char("createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt", "action", "entity", "entityId",
      "entityName", "actorName", "actorRole", "driverNumber", "changes"
    FROM (${Prisma.join(
      sources.map((source) => getSourceQuery(source, query, timeZone)),
      " UNION ALL ",
    )}) events
    ORDER BY events."createdAt" DESC, events."id" COLLATE "C" DESC
    LIMIT ${pageSize + 1}::int`;

  // The extra one only says that there is more
  const items = rows.slice(0, pageSize).map(toActivityItem);
  const last = items.at(-1);
  return { items, nextCursor: last && rows.length > pageSize ? `${last.createdAt}_${last.id}` : null };
}
