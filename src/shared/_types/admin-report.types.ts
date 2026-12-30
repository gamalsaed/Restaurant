// Types only, so client components can import this file

export type ReportPeriod = "day" | "week" | "month";

export type ReportQuery = {
  // A day at the restaurant, "YYYY-MM-DD"
  date: string;
  period: ReportPeriod;
};

// Both days are included
export type ReportRange = { from: string; to: string };

export type ReportStatus =
  | "DELIVERED"
  | "OUT_FOR_DELIVERY"
  | "IN_PROGRESS"
  | "PENDING"
  | "FAILED_DELIVERY";

export type ReportFailureReason = "NO_ANSWER" | "WRONG_ADDRESS" | "OTHER" | "NOT_RECORDED";

// Money is a string with two decimals, like the orders API
export type AdminReport = ReportQuery & {
  ranges: Record<ReportPeriod, ReportRange>;
  timeZone: string;
  currency: string;
  // ISO date in UTC
  generatedAt: string;
  // Null when the system has never recorded a completed delivery. That isn't the same as zero sales
  sales: Record<ReportPeriod, string> | null;
  // Completed orders without a delivery time. They can't be placed in a period, so no amount has them
  undatedOrders: number;
  // The top ones, then the rest together with a null name
  categories: { name: string | null; total: string }[];
  products: { id: string | null; nameAr: string; nameEn: string | null; orders: number }[];
  recentOrders: { number: number; total: string; deliveredAt: string }[];
  statuses: { status: ReportStatus; orders: number }[];
  // Null when the system has never recorded how an attempt ended
  failures: { reason: ReportFailureReason; orders: number }[] | null;
  drivers: {
    // How many there are. The list can have the top ones only
    total: number;
    list: { id: string; number: number; name: string; completed: number; failed: number }[];
  } | null;
};

export type AdminReportResponse = { success: true; data: AdminReport };
