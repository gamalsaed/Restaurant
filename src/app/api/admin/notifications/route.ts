import { connection, type NextRequest } from "next/server";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { notificationPermissions } from "@/lib/permissions";
import { privateResponse } from "@/lib/private-response";
import { notificationCursorSchema, notificationIdSchema } from "@/shared/_schemas/notification.schema";
import {
  getAdminNotifications,
  markAdminNotificationRead,
} from "@/shared/_services/notification.service";

// Protected, staff with orders.view or menu.manage. Each gets only the kinds they may see
export function GET(request: NextRequest) {
  return privateResponse(async () => {
    await connection();
    const admin = await requireAdmin(...notificationPermissions);
    const cursor = notificationCursorSchema.parse(request.nextUrl.searchParams.get("cursor"));
    const include = request.nextUrl.searchParams.get("include")?.split(",") ?? [];
    return Response.json(
      await getAdminNotifications(admin, cursor, {
        withCombos: include.includes("combos"),
        withOutcomes: include.includes("outcomes"),
      }),
    );
  });
}

export function PATCH(request: NextRequest) {
  return privateResponse(async () => {
    const admin = await requireAdminMutation(...notificationPermissions);
    const id = notificationIdSchema.parse(request.nextUrl.searchParams.get("id"));
    await markAdminNotificationRead(admin, id);
    return Response.json({ id });
  });
}
