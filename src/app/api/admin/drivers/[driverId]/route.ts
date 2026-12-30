import { connection } from "next/server";
import { adminDriverParamsSchema } from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import { getAdminDriver } from "@/features/admin-drivers/_services/admin-drivers.service";
import type { AdminDriverResponse } from "@/features/admin-drivers/_types/admin-drivers.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/drivers/[driverId]">;

// Protected, admins only

async function getDriver({ params }: Context) {
    await requireAdmin();

    const { driverId } = adminDriverParamsSchema.parse(await params);
    const body: AdminDriverResponse = { success: true, data: await getAdminDriver(driverId) };
    return Response.json(body);
}

export async function GET(_request: Request, context: Context) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await getDriver(context).catch(handleApiError);
    // Drivers' contact details: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
