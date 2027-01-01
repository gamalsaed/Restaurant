import { connection, type NextRequest } from "next/server";
import { adminOrderParamsSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { driverOptionsQuerySchema } from "@/features/admin-orders/_schemas/admin-order-drivers.schema";
import { getDriverOptions } from "@/features/admin-orders/_services/admin-order-drivers.service";
import type { DriverOptionsResponse } from "@/features/admin-orders/_types/admin-order-drivers.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/orders/[orderId]/driver-options">;

// Protected, staff with orders.process

async function listDrivers({ nextUrl }: NextRequest, { params }: Context) {
    await requireAdmin("orders.process");

    const { orderId } = adminOrderParamsSchema.parse(await params);
    const query = driverOptionsQuerySchema.parse(Object.fromEntries(nextUrl.searchParams));

    const body: DriverOptionsResponse = { success: true, ...(await getDriverOptions(orderId, query)) };
    return Response.json(body);
}

export async function GET(request: NextRequest, context: Context) {
    // The same as the orders list: never run it during the build
    await connection();
    const response = await listDrivers(request, context).catch(handleApiError);
    // Phone numbers: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
