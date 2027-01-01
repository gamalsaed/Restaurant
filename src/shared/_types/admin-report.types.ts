// Types only, so client components can import this file

import type { OrderStatus } from "@/generated/prisma/enums";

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
  // The food after the coupons, without delivery
  sales: Record<ReportPeriod, string> | null;
  // What the coupons took off the same orders. Null together with the sales
  discounts: Record<ReportPeriod, string> | null;
  // Completed orders without a delivery time. They can't be placed in a period, so no amount has them
  undatedOrders: number;
  // Before the coupons, one takes off the whole order and not an item.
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

// Orders delivered in a period. The average is of the same orders, null when there are none
export type DeliveredTotals = { sales: string; orders: number; average: string | null };

// The report of the same moment, and what only the overview page shows
export type AdminOverview = {
  report: AdminReport;
  delivered: DeliveredTotals;
  // Until the same moment of the period when the chosen one isn't over yet.
  // Null when the records start after the previous period did, so it isn't a whole one
  previousDelivered: DeliveredTotals | null;
  // Every order created in the period by its status now, rejected and cancelled ones too
  incoming: { status: OrderStatus; orders: number }[];
  previousIncoming: number | null;
  // The days of the period. One day alone gets its whole week
  days: { date: string; sales: string; orders: number }[];
};

export type AdminReportResponse = { success: true; data: AdminReport };
