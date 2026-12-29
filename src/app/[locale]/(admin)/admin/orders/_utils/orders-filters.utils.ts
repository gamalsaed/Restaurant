import type { AdminOrderDriver } from "@/features/admin-orders/_types/admin-orders.types";

// Today at the restaurant as "YYYY-MM-DD", wherever the admin's computer is
export const getToday = (timeZone: string, now = new Date()) =>
  // Canada writes dates this way
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

// Two drivers can have the same name, then only the number tells them apart
export const hasSameName = (drivers: AdminOrderDriver[], { id, name }: AdminOrderDriver) =>
  drivers.some((driver) => driver.id !== id && driver.name.trim() === name.trim());
