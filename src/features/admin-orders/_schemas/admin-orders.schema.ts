import { z } from "zod";
import { OrderStatus } from "@/generated/prisma/enums";

// The biggest number an Int column can hold. Anything above it makes the database fail
export const maxInt = 2_147_483_647;

export const maxSearchLength = 100;

// Postgres can't store this character, so a query with it would fail
const text = z.string().trim().refine((value) => !value.includes("\0"), "Invalid character");

const positiveInt = z.string().regex(/^\d+$/, "Must be a positive whole number").transform(Number);

// The same in every list with pages and a search box
export const pageFields = {
  page: positiveInt.pipe(z.number().min(1).max(maxInt)).default(1),
  limit: positiveInt.pipe(z.number().min(1).max(100)).default(10),
  search: text
    .pipe(z.string().max(maxSearchLength))
    .transform((value) => value || undefined)
    .optional(),
};

// Written with "not above" so a limit like "abc" isn't reported as a bad page too
export const isPageInRange = ({ page, limit }: { page: number; limit: number }) =>
  !((page - 1) * limit > maxInt);

export const pageTooLarge = { path: ["page"], message: "Page is too large" };

// Postgres has no year 0
const orderDate = z.iso.date().refine((value) => value >= "0001-01-01", "Invalid date");

export const adminOrdersQuerySchema = z
  .object({
    ...pageFields,
    buyer: z.enum(["guest", "registered"]).optional(),
    status: z.enum(OrderStatus).optional(),
    // A driver's user id, or "unassigned"
    driverId: text.pipe(z.string().min(1).max(100)).optional(),
    date: orderDate.optional(),
    endDate: orderDate.optional(),
    // Counted back from now, so it isn't the same as today's date
    createdWithin: z.enum(["24h"]).optional(),
    sort: z.enum(["asc", "desc"]).default("desc"),
    sortBy: z.enum(["createdAt", "number", "total"]).default("createdAt"),
  })
  .refine(({ date, endDate }) => !endDate || (!!date && endDate >= date), {
    path: ["endDate"], message: "Invalid date range",
  })
  .refine(isPageInRange, pageTooLarge);
