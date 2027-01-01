import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { adminOrdersQuerySchema } from "@/features/admin-orders/_schemas/admin-orders.schema";
import { getAdminOrders } from "@/features/admin-orders/_services/admin-orders.service";
import type {
    AdminOrdersErrorResponse,
    AdminOrdersResponse,
} from "@/features/admin-orders/_types/admin-orders.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

// Protected, staff with orders.view

async function listOrders({ nextUrl }: NextRequest) {
    await requireAdmin("orders.view");

    const query = adminOrdersQuerySchema.safeParse(Object.fromEntries(nextUrl.searchParams));
    if (!query.success) {
        const { fieldErrors: fields } = z.flattenError(query.error);
        const body: AdminOrdersErrorResponse = { error: "Invalid data", fields };
        return Response.json(body, { status: 400 });
    }

    const body: AdminOrdersResponse = { success: true, ...(await getAdminOrders(query.data)) };
    return Response.json(body);
}

export async function GET(request: NextRequest) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listOrders(request).catch(handleApiError);
    // Customer data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
