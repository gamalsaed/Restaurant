import { connection, type NextRequest } from "next/server";
import {
    adminDriverHistoryQuerySchema,
    adminDriverParamsSchema,
} from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import { getAdminDriverHistory } from "@/features/admin-drivers/_services/admin-drivers.service";
import type { AdminDriverHistoryResponse } from "@/features/admin-drivers/_types/admin-drivers.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/drivers/[driverId]/history">;

// Protected, staff with drivers.manage

async function listAttempts({ nextUrl }: NextRequest, { params }: Context) {
    await requireAdmin("drivers.manage");

    const { driverId } = adminDriverParamsSchema.parse(await params);
    const query = adminDriverHistoryQuerySchema.parse(Object.fromEntries(nextUrl.searchParams));
    const body: AdminDriverHistoryResponse = {
        success: true,
        ...(await getAdminDriverHistory(driverId, query)),
    };
    return Response.json(body);
}

export async function GET(request: NextRequest, context: Context) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listAttempts(request, context).catch(handleApiError);
    // Private data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
