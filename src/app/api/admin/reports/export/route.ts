import { getTranslations } from "next-intl/server";
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { getToday } from "@/app/[locale]/(admin)/admin/orders/_utils/orders-filters.utils";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { routing } from "@/i18n/routing";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";
import { buildReportQuerySchema } from "@/shared/_schemas/admin-report.schema";
import { getAdminReport } from "@/shared/_services/admin-report.service";
import type { AdminReport } from "@/shared/_types/admin-report.types";
import { getQueryValues, toCsv } from "@/shared/_utils/admin-report.utils";

// Protected, staff with reports.export

type Locale = (typeof routing.locales)[number];

// Every row is: section, item, measure, value. The same numbers as the page, nothing is calculated here
async function getRows(report: AdminReport, locale: Locale) {
  const t = await getTranslations({ locale, namespace: "Admin.Reports" });
  const tStatus = await getTranslations({ locale, namespace: "OrderStatus" });
  const { ranges, period, timeZone, currency } = report;
  const missing = t("notAvailable");

  // Swedish writes "2026-06-24 14:30", which Excel reads as a date in any language
  const time = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" });
  const formatTime = (value: string) => time.format(new Date(value));

  const amount = `${t("csv.amount")} (${currency})`;
  const orders = t("csv.orders");
  const attempts = t("csv.attempts");

  const rows = [
    [t("csv.section"), t("csv.item"), t("csv.measure"), t("csv.value")],
    [t("title"), t("csv.from"), t(`periods.${period}`), ranges[period].from],
    [t("title"), t("csv.to"), t(`periods.${period}`), ranges[period].to],
    [t("title"), t("csv.generatedAt"), timeZone, formatTime(report.generatedAt)],
    ...(["day", "week", "month"] as const).map((name) => [
      t("csv.sales"),
      `${t(`periods.${name}`)} (${ranges[name].from} / ${ranges[name].to})`,
      amount,
      report.sales?.[name] ?? missing,
    ]),
    ...(["day", "week", "month"] as const).map((name) => [
      t("csv.sales"),
      `${t(`periods.${name}`)} (${ranges[name].from} / ${ranges[name].to})`,
      `${t("csv.discounts")} (${currency})`,
      report.discounts?.[name] ?? missing,
    ]),
  ];
  if (report.undatedOrders) {
    rows.push([t("csv.sales"), t("csv.undated"), orders, `${report.undatedOrders}`]);
  }

  // An empty section still gets a row, so nobody thinks the file is cut
  const addSection = (title: string, isRecorded: boolean, items: string[][]) => {
    if (!isRecorded) rows.push([title, "", "", missing]);
    else if (!items.length) rows.push([title, "", "", t("empty")]);
    else rows.push(...items.map((item) => [title, ...item]));
  };

  const hasSales = report.sales !== null;
  addSection(
    t("categories.title"),
    hasSales,
    report.categories.map(({ name, total }) => [
      name ?? t("categories.rest"),
      `${t("csv.amountBeforeDiscounts")} (${currency})`,
      total,
    ]),
  );
  addSection(
    t("products.title"),
    hasSales,
    report.products.map((product) => [
      (locale === "en" && product.nameEn) || product.nameAr,
      orders,
      `${product.orders}`,
    ]),
  );
  addSection(
    t("recent.title"),
    hasSales,
    report.recentOrders.flatMap(({ number, total, deliveredAt }) => [
      [`#${number}`, t("csv.deliveredAt"), formatTime(deliveredAt)],
      [`#${number}`, `${t("csv.totalWithDelivery")} (${currency})`, total],
    ]),
  );
  addSection(
    t("statuses.title"),
    true,
    report.statuses.map((row) => [tStatus(row.status), orders, `${row.orders}`]),
  );
  addSection(
    t("failures.title"),
    report.failures !== null,
    (report.failures ?? []).map((row) => [t(`failures.${row.reason}`), orders, `${row.orders}`]),
  );
  addSection(
    t("drivers.title"),
    report.drivers !== null,
    (report.drivers?.list ?? []).flatMap(({ name, number, completed, failed }) => {
      const driver = t("drivers.name", { name, number });
      return [
        [driver, `${attempts} - ${t("drivers.completed")}`, `${completed}`],
        [driver, `${attempts} - ${t("drivers.failed")}`, `${failed}`],
      ];
    }),
  );
  return rows;
}

async function exportReport({ nextUrl }: NextRequest) {
  await requireAdmin("reports.export");

  const settings = await getRestaurantSettings();
  const { locale, ...query } = buildReportQuerySchema(getToday(settings.timeZone))
    .extend({ locale: z.enum(routing.locales).default(routing.defaultLocale) })
    .parse(getQueryValues(nextUrl.searchParams));
  const report = await getAdminReport(query, settings, { allDrivers: true });
  const { from, to } = report.ranges[query.period];

  return new Response(toCsv(await getRows(report, locale)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sales-report-${query.period}-${from}-to-${to}.csv"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: NextRequest) {
  await connection();
  const response = await exportReport(request).catch(handleApiError);
  // Private figures: no browser or proxy may keep a copy, not even of an error
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
