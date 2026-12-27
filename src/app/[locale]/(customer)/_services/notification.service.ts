import type { Notification } from "../_types/notification.types";

// Sample data, replace it once notifications are saved in the database

export const notifications: Notification[] = [
  { id: "3", type: "ORDER_OUT_FOR_DELIVERY", orderNumber: 1048, readAt: null },
  {
    id: "2",
    type: "ORDER_ACCEPTED",
    orderNumber: 1048,
    readAt: new Date("2026-12-26T13:30:00+02:00"),
  },
  {
    id: "1",
    type: "NEW_ORDER",
    orderNumber: 1048,
    readAt: new Date("2026-12-26T13:21:00+02:00"),
  },
];
