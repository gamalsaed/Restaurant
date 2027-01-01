import { orderReasonSchema } from "@/features/admin-orders/_schemas/admin-order-actions.schema";
import { adminOrderParamsSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { closeDeliveryFailure } from "@/features/admin-orders/_services/admin-order-actions.service";
import type { CloseFailureResponse } from "@/features/admin-orders/_types/admin-order-actions.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/orders/[orderId]/close-failure">;

// Protected, staff with orders.cancel

async function runCloseDeliveryFailure(request: Request, { params }: Context) {
    const { id: adminId } = await requireAdminMutation("orders.cancel");

    const { orderId } = adminOrderParamsSchema.parse(await params);
    const { reason } = orderReasonSchema.parse(await readJsonBody(request));

    const body: CloseFailureResponse = {
        success: true,
        data: await closeDeliveryFailure({ orderId, adminId, reason }),
    };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await runCloseDeliveryFailure(request, context).catch(handleApiError);
    // Customer data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
