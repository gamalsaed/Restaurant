import { acceptOrderSchema } from "@/features/admin-orders/_schemas/admin-order-actions.schema";
import { adminOrderParamsSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { acceptOrder } from "@/features/admin-orders/_services/admin-order-actions.service";
import type { AdminOrderActionResponse } from "@/features/admin-orders/_types/admin-order-actions.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/orders/[orderId]/accept">;

// Protected, staff with orders.process

async function runAcceptOrder(request: Request, { params }: Context) {
    const { id: adminId } = await requireAdminMutation("orders.process");

    const { orderId } = adminOrderParamsSchema.parse(await params);
    acceptOrderSchema.parse(await readJsonBody(request));

    const body: AdminOrderActionResponse = {
        success: true,
        data: await acceptOrder({ orderId, adminId }),
    };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await runAcceptOrder(request, context).catch(handleApiError);
    // Customer data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
