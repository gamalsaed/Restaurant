import { getTranslations } from "next-intl/server";
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { adminCustomersQuerySchema } from "@/features/admin-customers/_schemas/admin-customers.schema";
import { getAdminCustomers } from "@/features/admin-customers/_services/admin-customers.service";
import { getCustomerCode } from "@/features/admin-customers/_utils/customer.utils";
import { adminOrdersQuerySchema } from "@/features/admin-orders/_schemas/admin-orders.schema";
import { getAdminOrders } from "@/features/admin-orders/_services/admin-orders.service";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { requireAdmin } from "@/lib/api-auth";
import { can } from "@/lib/permissions";
import { privateResponse } from "@/lib/private-response";
import { toCsv } from "@/shared/_utils/admin-report.utils";

// Protected: exporting requires both the report permission and access to the source list.
export async function GET(request: NextRequest) {
  await connection();
  return privateResponse(async () => {
    const { role } = await requireAdmin("reports.export");
    if (!can(role, "orders.view", "customers.manage")) return Response.json({ error: "Forbidden" }, { status: 403 });
    const params = Object.fromEntries(request.nextUrl.searchParams);
    delete params.page;
    delete params.limit;
    const kind = z.enum(["orders", "customers"]).parse(params.kind);
    if (!can(role, kind === "orders" ? "orders.view" : "customers.manage")) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    const locale = z.enum(["ar", "en"]).parse(params.locale);
    const { currency, timeZone } = await getRestaurantSettings();
    const time = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" });
    // A bounded single page avoids skipping rows as new orders arrive.
    const page = { page: 1, limit: 5000 };
    const tooMany = () => Response.json({ error: "Narrow the filters" }, { status: 413 });
    const rows: string[][] = [];
    if (kind === "orders") {
      const result = await getAdminOrders({ ...adminOrdersQuerySchema.parse(params), ...page });
      if (result.pagination.total > page.limit) return tooMany();
      const t = await getTranslations({ locale, namespace: "Admin.Orders.Table" });
      const status = await getTranslations({ locale, namespace: "OrderStatus" });
      rows.push([t("number"), t("customer"), t("status"), t("total") + " " + currency, t("createdAt")]);
      for (const row of result.data) {
        rows.push([String(row.number), row.customerName, status(row.status), row.total, time.format(new Date(row.createdAt))]);
      }
    } else {
      const result = await getAdminCustomers({ ...adminCustomersQuerySchema.parse(params), ...page });
      if (result.pagination.total > page.limit) return tooMany();
      const t = await getTranslations({ locale, namespace: "Admin.Customers.Table" });
      const status = await getTranslations({ locale, namespace: "Admin.Customers.Status" });
      rows.push([t("number"), t("name"), t("account"), t("ordersCount"), t("createdAt")]);
      for (const row of result.data) {
        rows.push([getCustomerCode(row.number), row.name, status(row.accountStatus), String(row.ordersCount), time.format(new Date(row.createdAt))]);
      }
    }
    return new Response(toCsv(rows), { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="' + kind + '.csv"',
      "X-Content-Type-Options": "nosniff",
    } });
  });
}
