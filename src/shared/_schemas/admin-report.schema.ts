import { z } from "zod";

// The first day a report can start from. No order is older than this
export const firstReportDate = "2000-01-01";

// today is the day at the restaurant, the server's own day can be another one
const getFields = (today: string) => ({
  date: z.iso
    .date()
    .refine((value) => value >= firstReportDate, "Date is too old")
    .refine((value) => value <= today, "Date is in the future"),
  period: z.enum(["day", "week", "month"]),
});

// For the API: a bad value is an error
export function buildReportQuerySchema(today: string) {
  const { date, period } = getFields(today);
  return z.object({ date: date.default(today), period: period.default("week") });
}

// For the pages: a bad value in the link falls back to the default
export function buildReportPageSchema(today: string) {
  const { date, period } = getFields(today);
  return z.object({ date: date.catch(today), period: period.catch("week") });
}
