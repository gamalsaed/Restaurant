import { createParser, createSerializer, type inferParserType } from "nuqs/server";
import type { z } from "zod";
import { isPageInRange } from "@/features/admin-orders/_schemas/admin-orders.schema";
import { adminDriversQuerySchema } from "../_schemas/admin-drivers.schema";
import type { AdminDriversQuery } from "../_types/admin-drivers.types";

const { shape } = adminDriversQuerySchema;
const defaults = adminDriversQuerySchema.parse({});

// The URL follows the API's own rules. A bad value counts as missing
const parseWith = <T extends string | number>(schema: z.ZodType<T | undefined>) =>
  createParser<T>({
    parse: (value) => schema.safeParse(value).data ?? null,
    serialize: String,
  });

// The search text is left out on purpose, it holds names and phone numbers
export const driversUrlParsers = {
  page: parseWith(shape.page).withDefault(defaults.page),
  status: parseWith(shape.status),
};

type DriversUrlState = inferParserType<typeof driversUrlParsers>;

const addToUrl = createSerializer(driversUrlParsers);

// The driver's page carries the list's page and status, so "back" opens the same list after a refresh too
export const getDriverHref = (driverId: string, { page, status }: AdminDriversQuery) =>
  addToUrl(`/admin/delivery/${encodeURIComponent(driverId)}`, { page, status: status ?? null });

export const getDriversHref = (url: DriversUrlState) => addToUrl("/admin/delivery", url);

export const parseSearch = (input: string) => shape.search.safeParse(input).data;

export function toAdminDriversQuery(
  { page, status }: DriversUrlState,
  search?: string,
): AdminDriversQuery {
  const query = { page, limit: defaults.limit, search, status: status ?? undefined };
  // A page can be a real number but too far for the API
  return isPageInRange(query) ? query : { ...query, page: defaults.page };
}
