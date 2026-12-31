import { connection, type NextRequest } from "next/server";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { privateResponse } from "@/lib/private-response";
import { notificationCursorSchema, notificationIdSchema } from "@/shared/_schemas/notification.schema";
import {
  getAdminNotifications,
  markAdminNotificationRead,
} from "@/shared/_services/notification.service";

// Protected, admins only
export function GET(request: NextRequest) {
  return privateResponse(async () => {
    await connection();
    const admin = await requireAdmin();
    const cursor = notificationCursorSchema.parse(request.nextUrl.searchParams.get("cursor"));
    const include = request.nextUrl.searchParams.get("include")?.split(",") ?? [];
    return Response.json(
      await getAdminNotifications(admin.id, cursor, {
        withCombos: include.includes("combos"),
        withOutcomes: include.includes("outcomes"),
      }),
    );
  });
}

export function PATCH(request: NextRequest) {
  return privateResponse(async () => {
    const admin = await requireAdminMutation();
    const id = notificationIdSchema.parse(request.nextUrl.searchParams.get("id"));
    await markAdminNotificationRead(admin.id, id);
    return Response.json({ id });
  });
}
