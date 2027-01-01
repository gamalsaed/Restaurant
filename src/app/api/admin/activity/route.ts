import { connection, type NextRequest } from "next/server";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { requireAdmin } from "@/lib/api-auth";
import { privateResponse } from "@/lib/private-response";
import { activityQuerySchema } from "@/shared/_schemas/admin-activity.schema";
import { getActivity } from "@/shared/_services/admin-activity.service";
import type { ActivityResponse } from "@/shared/_types/admin-activity.types";
import { getQueryValues } from "@/shared/_utils/admin-report.utils";

// Protected, only the owner has activity.view. Read only, nothing here changes or deletes the history
export async function GET(request: NextRequest) {
  await connection();
  return privateResponse(async () => {
    await requireAdmin("activity.view");
    const query = activityQuerySchema.parse(getQueryValues(request.nextUrl.searchParams));
    const { timeZone } = await getRestaurantSettings();
    const body: ActivityResponse = { success: true, data: await getActivity(query, timeZone) };
    return Response.json(body);
  });
}
