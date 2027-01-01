import { connection } from "next/server";
import { zoneUpdateSchema } from "@/features/admin-settings/_schemas/admin-settings.schema";
import { editAdminZone, getAdminZones } from "@/features/admin-settings/_services/admin-zones.service";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { privateResponse } from "@/lib/private-response";

// Protected: settings.manage for both operations.
export async function GET() {
  await connection();
  return privateResponse(async () => {
    await requireAdmin("settings.manage");
    return Response.json({ data: await getAdminZones() });
  });
}

export function PATCH(request: Request) {
  return privateResponse(async () => {
    const admin = await requireAdminMutation("settings.manage");
    const input = zoneUpdateSchema.parse(await readJsonBody(request));
    return Response.json({ data: await editAdminZone(admin, input) });
  });
}
