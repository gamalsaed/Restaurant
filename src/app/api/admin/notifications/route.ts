import { connection, type NextRequest } from "next/server";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";
import { notificationCursorSchema, notificationIdSchema } from "@/shared/_schemas/notification.schema";
import {
  getAdminNotifications,
  markAdminNotificationRead,
} from "@/shared/_services/notification.service";

// Protected, admins only
async function privateResponse(action: () => Promise<Response>) {
  const response = await action().catch(handleApiError);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export function GET(request: NextRequest) {
  return privateResponse(async () => {
    await connection();
    const admin = await requireAdmin();
    const cursor = notificationCursorSchema.parse(request.nextUrl.searchParams.get("cursor"));
    const withCombos = request.nextUrl.searchParams.get("include") === "combos";
    return Response.json(await getAdminNotifications(admin.id, cursor, withCombos));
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
