import { createParser, createSerializer, type inferParserType } from "nuqs/server";
import type { z } from "zod";
import type { DataTableSorting } from "@/shared/_types/data-table.types";
import { adminOrdersQuerySchema } from "../_schemas/admin-orders.schema";
import type { AdminOrdersQuery } from "../_types/admin-orders.types";
import { serializeAdminOrdersQuery } from "./admin-orders-query.utils";

const { shape } = adminOrdersQuerySchema;

// page 1, 10 orders, newest first. The API uses the same defaults
export const defaultFilters = adminOrdersQuerySchema.parse({});

// The URL follows the API's own rules. A bad value counts as missing
const parseWith = <T extends string | number>(schema: z.ZodType<T | undefined>) =>
  createParser<T>({
    parse: (value) => schema.safeParse(value).data ?? null,
    serialize: String,
  });

export const ordersUrlParsers = {
  page: parseWith(shape.page).withDefault(defaultFilters.page),
  limit: parseWith(shape.limit).withDefault(defaultFilters.limit),
  buyer: parseWith(shape.buyer),
  status: parseWith(shape.status),
  // "all" is only for the dropdown, it's never a real driver
  driverId: parseWith(shape.driverId.refine((id) => id !== "all")),
  date: parseWith(shape.date),
  endDate: parseWith(shape.endDate),
  sort: parseWith(shape.sort).withDefault(defaultFilters.sort),
  sortBy: parseWith(shape.sortBy).withDefault(defaultFilters.sortBy),
};

export type OrdersUrlState = inferParserType<typeof ordersUrlParsers>;

const addToUrl = createSerializer(ordersUrlParsers);

// The order's page carries the list's filters, so "back" can open the same list after a refresh too.
// Only the parsers' own fields get in. That keeps the search text out
export const getOrderHref = (orderId: string, filters: AdminOrdersQuery) =>
  addToUrl(`/admin/orders/${encodeURIComponent(orderId)}`, filters);

export const getOrdersHref = (url: OrdersUrlState) => addToUrl("/admin/orders", url);

export const parseSearch = (input: string) => shape.search.safeParse(input).data;

export function toAdminOrdersQuery(url: OrdersUrlState, search?: string): AdminOrdersQuery {
  const filters = {
    ...url,
    search,
    buyer: url.buyer ?? undefined,
    status: url.status ?? undefined,
    driverId: url.driverId ?? undefined,
    date: url.date ?? undefined,
    endDate: url.date && url.endDate && url.endDate >= url.date ? url.endDate : undefined,
  };
  // A page and a limit can both be fine but too big together
  const query = Object.fromEntries(new URLSearchParams(serializeAdminOrdersQuery(filters)));
  return adminOrdersQuerySchema.safeParse(query).success
    ? filters
    : { ...filters, page: defaultFilters.page };
}

export const hasUrlChanges = (current: OrdersUrlState, changes: Partial<OrdersUrlState>) =>
  serializeAdminOrdersQuery(toAdminOrdersQuery(current)) !==
  serializeAdminOrdersQuery(toAdminOrdersQuery({ ...current, ...changes }));

export const toTableSorting = ({ sort, sortBy }: AdminOrdersQuery): DataTableSorting => ({
  id: sortBy,
  desc: sort === "desc",
});

// null when the API can't sort by that column
export function fromTableSorting({ id, desc }: DataTableSorting) {
  const sortBy = ordersUrlParsers.sortBy.parse(id);
  return sortBy && ({ sortBy, sort: desc ? "desc" : "asc" } as const);
}
