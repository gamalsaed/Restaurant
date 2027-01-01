import { connection } from "next/server";
import { adminOrderParamsSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { getAdminOrderDetails } from "@/features/admin-orders/_services/admin-order-details.service";
import type { AdminOrderDetailsResponse } from "@/features/admin-orders/_types/admin-order-details.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/orders/[orderId]">;

// Protected, staff with orders.view

async function getOrder({ params }: Context) {
    await requireAdmin("orders.view");

    const { orderId } = adminOrderParamsSchema.parse(await params);
    const body: AdminOrderDetailsResponse = {
        success: true,
        data: await getAdminOrderDetails(orderId),
    };
    return Response.json(body);
}

export async function GET(_request: Request, context: Context) {
    // The same as the orders list: never run it during the build
    await connection();
    const response = await getOrder(context).catch(handleApiError);
    // Customer data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
