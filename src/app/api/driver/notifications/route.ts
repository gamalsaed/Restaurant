import { connection, type NextRequest } from "next/server";
import { requireDriver, requireDriverMutation } from "@/lib/api-auth";
import { privateResponse } from "@/lib/private-response";
import { notificationCursorSchema, notificationIdSchema } from "@/shared/_schemas/notification.schema";
import {
  getDriverNotifications,
  markDriverNotificationRead,
} from "@/shared/_services/notification.service";

// Protected, drivers only
export async function GET(request: NextRequest) {
  await connection();
  return privateResponse(async () => {
    const { id } = await requireDriver();
    const cursor = notificationCursorSchema.parse(request.nextUrl.searchParams.get("cursor"));
    return Response.json(await getDriverNotifications(id, cursor));
  });
}

// Only marks it as read, so there is no body
export function PATCH(request: NextRequest) {
  return privateResponse(async () => {
    const driver = await requireDriverMutation();
    const id = notificationIdSchema.parse(request.nextUrl.searchParams.get("id"));
    await markDriverNotificationRead(driver.id, id);
    return Response.json({ id });
  });
}
