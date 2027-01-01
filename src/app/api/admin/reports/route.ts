import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { getToday } from "@/app/[locale]/(admin)/admin/orders/_utils/orders-filters.utils";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";
import { buildReportQuerySchema } from "@/shared/_schemas/admin-report.schema";
import { getAdminReport } from "@/shared/_services/admin-report.service";
import type { AdminReportResponse } from "@/shared/_types/admin-report.types";
import { getQueryValues } from "@/shared/_utils/admin-report.utils";

// Protected, staff with reports.view

async function readReport({ nextUrl }: NextRequest) {
  await requireAdmin("reports.view");

  const settings = await getRestaurantSettings();
  const query = buildReportQuerySchema(getToday(settings.timeZone)).safeParse(
    getQueryValues(nextUrl.searchParams),
  );
  if (!query.success) {
    const { fieldErrors: fields } = z.flattenError(query.error);
    return Response.json({ error: "Invalid data", fields }, { status: 400 });
  }

  const body: AdminReportResponse = { success: true, data: await getAdminReport(query.data, settings) };
  return Response.json(body);
}

export async function GET(request: NextRequest) {
  // Without this the build runs the route too, and logs an error that isn't real
  await connection();
  const response = await readReport(request).catch(handleApiError);
  // Private figures: no browser or proxy may keep a copy, not even of an error
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
