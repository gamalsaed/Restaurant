import { createParser, createSerializer, type inferParserType } from "nuqs/server";
import type { z } from "zod";
import { isPageInRange } from "@/features/admin-orders/_schemas/admin-orders.schema";
import { adminCustomersQuerySchema } from "../_schemas/admin-customers.schema";
import type { AdminCustomersQuery } from "../_types/admin-customers.types";

const { shape } = adminCustomersQuerySchema;
const defaults = adminCustomersQuerySchema.parse({});

// The URL follows the API's own rules. A bad value counts as missing
const parseWith = <T extends string | number>(schema: z.ZodType<T | undefined>) =>
  createParser<T>({
    parse: (value) => schema.safeParse(value).data ?? null,
    serialize: String,
  });

// The search text is left out on purpose, it holds names and phone numbers
export const customersUrlParsers = {
  page: parseWith(shape.page).withDefault(defaults.page),
  status: parseWith(shape.status),
};

type CustomersUrlState = inferParserType<typeof customersUrlParsers>;

const addToUrl = createSerializer(customersUrlParsers);

// The customer's page carries the list's page and status, so "back" opens the same list after a refresh too
export const getCustomerHref = (customerId: string, { page, status }: AdminCustomersQuery) =>
  addToUrl(`/admin/customers/${encodeURIComponent(customerId)}`, { page, status: status ?? null });

export const getCustomersHref = (url: CustomersUrlState) => addToUrl("/admin/customers", url);

export const parseSearch = (input: string) => shape.search.safeParse(input).data;

export function toAdminCustomersQuery(
  { page, status }: CustomersUrlState,
  search?: string,
): AdminCustomersQuery {
  const query = { page, limit: defaults.limit, search, status: status ?? undefined };
  // A page can be a real number but too far for the API
  return isPageInRange(query) ? query : { ...query, page: defaults.page };
}
