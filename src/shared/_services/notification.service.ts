import "server-only";

import { z } from "zod";
import { type ComboAction, Prisma } from "@/generated/prisma/client";
import { can, type Role } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import type { MissingComponent } from "../_types/admin-products.types";
import type {
  AdminNotification,
  ComboNotification,
  CustomerNotificationType,
  DriverNotification,
  NotificationsPage,
} from "../_types/notification.types";
import { isSameComponent } from "../_utils/combo.utils";
import { ServiceError } from "../_utils/service-error.utils";

const pageSize = 10;

const customerTypes: CustomerNotificationType[] = [
  "NEW_ORDER",
  "ORDER_ACCEPTED",
  "ORDER_REJECTED",
  "ORDER_CANCELLED",
  "ORDER_OUT_FOR_DELIVERY",
  "ORDER_DELIVERED",
  "DELIVERY_FAILED",
  "ASSIGNMENT_UPDATED",
  "DELIVERY_REVIEW_CLOSED",
];

// customerId must come from requireCustomer, never from the request.
// The restaurant gets some of the same types, so the order has to be the customer's own too
const ownedBy = (customerId: string) =>
  ({
    recipientId: customerId,
    type: { in: customerTypes },
    event: { order: { customerId } },
  }) satisfies Prisma.NotificationWhereInput;

export async function getCustomerNotifications(
  customerId: string,
  cursor: string | null = null,
): Promise<NotificationsPage> {
  const where = ownedBy(customerId);

  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      // The id keeps the order fixed when two were created at the same moment
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      // One extra row tells us if there is another page
      take: pageSize + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: {
        id: true,
        type: true,
        readAt: true,
        event: { select: { order: { select: { number: true } } } },
      },
    }),
    prisma.notification.count({ where: { ...where, readAt: null } }),
  ]);

  const page = rows.slice(0, pageSize);
  return {
    notifications: page.flatMap(({ id, type, readAt, event }) =>
      // The query only returns these types, and they are all about an order
      event ? [{ id, type: type as CustomerNotificationType, orderNumber: event.order.number, isRead: readAt !== null }] : [],
    ),
    unreadCount,
    nextCursor: rows.length > pageSize ? page[page.length - 1].id : null,
  };
}

// An admin who ordered back when accounts could have two roles keeps those for the customer feed
const newOrders = (adminId: string) =>
  ({
    type: "NEW_ORDER",
    event: { action: "CREATED", order: { OR: [{ customerId: null }, { customerId: { not: adminId } }] } },
  }) satisfies Prisma.NotificationWhereInput;

// How a delivery ended. The customer of the order gets the same types
const deliveryOutcomes = (adminId: string) =>
  ({
    type: { in: ["ORDER_DELIVERED", "DELIVERY_FAILED"] },
    event: { order: { OR: [{ customerId: null }, { customerId: { not: adminId } }] } },
  }) satisfies Prisma.NotificationWhereInput;

// From requireAdmin, never from the request
type Admin = { id: string; role: Role };

// What the page knows how to show. An app from before one of these doesn't get it or count it
type AdminFeed = { withCombos: boolean; withOutcomes: boolean };

// By what the role may see now, so older ones are hidden after a change of role. Prisma finds nothing for an empty OR
const forAdmin = ({ id, role }: Admin, { withCombos, withOutcomes }: AdminFeed) =>
  ({
    recipientId: id,
    OR: [
      ...(can(role, "orders.view") ? [newOrders(id), ...(withOutcomes ? [deliveryOutcomes(id)] : [])] : []),
      ...(withCombos && can(role, "menu.manage") ? [{ comboEventId: { not: null } }] : []),
    ],
  }) satisfies Prisma.NotificationWhereInput;

const savedComponentsSchema = z.array(
  z.object({
    productId: z.string(),
    variantId: z.string().nullable(),
    nameAr: z.string(),
    nameEn: z.string().nullable(),
    variantNameAr: z.string().nullable(),
    variantNameEn: z.string().nullable(),
  }),
);

// The event just before each of these, for the same combo, wherever its own notification is.
// A combo gets one with every change while it is stopped, so that is what was missing until then
async function getEventsBefore(eventIds: number[]) {
  if (eventIds.length === 0) return new Map<number, unknown>();
  const rows = await prisma.$queryRaw<{ id: number; action: ComboAction; components: unknown }[]>`
    SELECT e."id", previous."action"::text AS "action", previous."components"
    FROM "ComboEvent" e
    CROSS JOIN LATERAL (
      SELECT "action", "components" FROM "ComboEvent"
      WHERE "comboId" = e."comboId" AND "id" < e."id"
      ORDER BY "id" DESC LIMIT 1
    ) previous
    WHERE e."id" IN (${Prisma.join(eventIds)})`;
  return new Map(
    rows
      .filter(({ action }) => action === "STOPPED" || action === "PARTLY_RECOVERED")
      .map(({ id, components }) => [id, components]),
  );
}

type SavedEvent = {
  components: unknown;
  createdAt: Date;
  combo: { updatedAt: Date; comboItems: { productId: string; variantId: string | null }[] };
};

function getRecovery(event: SavedEvent, before: unknown): ComboNotification["recovery"] {
  const old = savedComponentsSchema.safeParse(before);
  const now = savedComponentsSchema.safeParse(event.components);
  if (!old.success || !now.success) return undefined;
  const items = old.data.filter((item) => !now.data.some((missing) => isSameComponent(missing, item)));
  if (items.length === 0) return undefined;
  // An item also stops being missing when it is taken out of the combo. It came back for sure only when
  // it is still in the combo, and the combo itself wasn't edited after the event
  const { updatedAt, comboItems } = event.combo;
  const isBack =
    updatedAt <= event.createdAt && items.every((item) => comboItems.some((current) => isSameComponent(current, item)));
  return { items, isBack };
}

export async function getAdminNotifications(
  admin: Admin,
  cursor: string | null,
  feed: AdminFeed,
): Promise<NotificationsPage> {
  const where = forAdmin(admin, feed);
  if (cursor && !(await prisma.notification.count({ where: { ...where, id: cursor } }))) {
    throw new ServiceError("not-found", "Notification not found");
  }
  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: pageSize + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: {
        id: true,
        type: true,
        readAt: true,
        event: { select: { orderId: true, order: { select: { number: true } } } },
        comboEvent: {
          select: {
            id: true,
            components: true,
            createdAt: true,
            combo: {
              select: {
                id: true,
                nameAr: true,
                nameEn: true,
                status: true,
                comboStop: true,
                updatedAt: true,
                comboItems: { select: { productId: true, variantId: true } },
                comboEvents: { orderBy: { id: "desc" }, take: 1, select: { id: true } },
              },
            },
          },
        },
      },
    }),
    prisma.notification.count({ where: { ...where, readAt: null } }),
  ]);
  const page = rows.slice(0, pageSize);
  const eventsBefore = await getEventsBefore(
    page.flatMap(({ type, comboEvent }) => (comboEvent && type !== "COMBO_STOPPED" ? [comboEvent.id] : [])),
  );
  return {
    notifications: page.flatMap(({ id, type, readAt, event, comboEvent }): NotificationsPage["notifications"] => {
      const isRead = readAt !== null;
      if (event) {
        return [
          {
            id,
            type: type as AdminNotification["type"],
            orderId: event.orderId,
            orderNumber: event.order.number,
            isRead,
          },
        ];
      }
      if (!comboEvent) return [];
      const { status, comboStop, comboEvents, id: comboId, nameAr, nameEn } = comboEvent.combo;
      const isStopped = status === "PUBLISHED" && (comboStop === "BLOCKED" || comboStop === "READY");
      const recovery = getRecovery(comboEvent, eventsBefore.get(comboEvent.id));
      return [
        {
          id,
          type: type as ComboNotification["type"],
          comboId,
          nameAr,
          nameEn,
          components: comboEvent.components as MissingComponent[],
          ...(recovery && { recovery }),
          isCurrent: isStopped && comboEvents[0]?.id === comboEvent.id,
          isRead,
        },
      ];
    }),
    unreadCount,
    nextCursor: rows.length > pageSize ? rows[pageSize - 1].id : null,
  };
}

// driverId must come from requireDriver. Only what the restaurant gave them or took back
const forDriver = (driverId: string) =>
  ({
    recipientId: driverId,
    type: { in: ["DRIVER_ASSIGNED", "ASSIGNMENT_CANCELLED"] },
    eventId: { not: null },
  }) satisfies Prisma.NotificationWhereInput;

export async function getDriverNotifications(
  driverId: string,
  cursor: string | null,
): Promise<NotificationsPage> {
  const where = forDriver(driverId);
  if (cursor && !(await prisma.notification.count({ where: { ...where, id: cursor } }))) {
    throw new ServiceError("not-found", "Notification not found");
  }

  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: pageSize + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: {
        id: true,
        type: true,
        createdAt: true,
        readAt: true,
        event: { select: { order: { select: { number: true } } } },
      },
    }),
    prisma.notification.count({ where: { ...where, readAt: null } }),
  ]);

  const page = rows.slice(0, pageSize);
  return {
    notifications: page.flatMap(({ id, type, createdAt, readAt, event }): DriverNotification[] =>
      event
        ? [
            {
              id,
              type: type as DriverNotification["type"],
              orderNumber: event.order.number,
              createdAt: createdAt.toISOString(),
              isRead: readAt !== null,
            },
          ]
        : [],
    ),
    unreadCount,
    nextCursor: rows.length > pageSize ? page[page.length - 1].id : null,
  };
}

export function markDriverNotificationRead(driverId: string, id: string) {
  return markRead({ ...forDriver(driverId), id });
}

export function markNotificationRead(customerId: string, id: string) {
  return markRead({ ...ownedBy(customerId), id });
}

export function markAdminNotificationRead(admin: Admin, id: string) {
  return markRead({ ...forAdmin(admin, { withCombos: true, withOutcomes: true }), id });
}

export async function markAdminFeedRead(admin: Admin, through: string) {
  const scope = forAdmin(admin, { withCombos: true, withOutcomes: true });
  const last = await prisma.notification.findFirst({
    where: { ...scope, id: through },
    select: { createdAt: true },
  });
  if (!last) throw new ServiceError("not-found", "Notification not found");

  // Leave notifications that arrived after the displayed feed unread.
  return prisma.notification.updateMany({
    where: {
      AND: [scope, { OR: [
        { createdAt: { lt: last.createdAt } },
        { createdAt: last.createdAt, id: { lte: through } },
      ] }],
      readAt: null,
    },
    data: { readAt: new Date() },
  });
}

async function markRead(where: Prisma.NotificationWhereInput) {

  // Only unread ones, so opening it again keeps the first read time
  const { count } = await prisma.notification.updateMany({
    where: { ...where, readAt: null },
    data: { readAt: new Date() },
  });
  if (count > 0) return;

  // Nothing changed: it's already read, or it isn't in this account's feed
  if ((await prisma.notification.count({ where })) === 0) {
    throw new ServiceError("not-found", "Notification not found");
  }
}
