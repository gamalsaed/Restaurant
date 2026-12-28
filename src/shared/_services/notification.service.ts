import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { CustomerNotificationType, NotificationsPage } from "../_types/notification.types";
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
    notifications: page.map(({ id, type, readAt, event }) => ({
      id,
      // The query only returns these types
      type: type as CustomerNotificationType,
      orderNumber: event.order.number,
      isRead: readAt !== null,
    })),
    unreadCount,
    nextCursor: rows.length > pageSize ? page[page.length - 1].id : null,
  };
}

export async function markNotificationRead(customerId: string, id: string) {
  const where = { ...ownedBy(customerId), id };

  // Only unread ones, so opening it again keeps the first read time
  const { count } = await prisma.notification.updateMany({
    where: { ...where, readAt: null },
    data: { readAt: new Date() },
  });
  if (count > 0) return;

  // Nothing changed: it's already read, or it isn't this customer's
  if ((await prisma.notification.count({ where })) === 0) {
    throw new ServiceError("not-found", "Notification not found");
  }
}
