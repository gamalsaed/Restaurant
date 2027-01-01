import { connection, type NextRequest } from "next/server";
import {
    adminCustomerOrdersQuerySchema,
    adminCustomerParamsSchema,
} from "@/features/admin-customers/_schemas/admin-customers.schema";
import { getAdminCustomerOrders } from "@/features/admin-customers/_services/admin-customers.service";
import type { AdminCustomerOrdersResponse } from "@/features/admin-customers/_types/admin-customers.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/customers/[customerId]/orders">;

// Protected, staff with customers.manage

async function listOrders({ nextUrl }: NextRequest, { params }: Context) {
    await requireAdmin("customers.manage");

    const { customerId } = adminCustomerParamsSchema.parse(await params);
    const query = adminCustomerOrdersQuerySchema.parse(Object.fromEntries(nextUrl.searchParams));
    const body: AdminCustomerOrdersResponse = {
        success: true,
        ...(await getAdminCustomerOrders(customerId, query)),
    };
    return Response.json(body);
}

export async function GET(request: NextRequest, context: Context) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listOrders(request, context).catch(handleApiError);
    // Customer data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
