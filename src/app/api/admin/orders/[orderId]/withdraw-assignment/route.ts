import { withdrawAssignmentSchema } from "@/features/admin-orders/_schemas/admin-delivery-trips.schema";
import { adminOrderParamsSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { withdrawAssignment } from "@/features/admin-orders/_services/admin-delivery-trips.service";
import type { WithdrawAssignmentResponse } from "@/features/admin-orders/_types/admin-delivery-trips.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/orders/[orderId]/withdraw-assignment">;

// Protected, staff with orders.process

async function runWithdraw(request: Request, { params }: Context) {
    const { id: adminId } = await requireAdminMutation("orders.process");

    const { orderId } = adminOrderParamsSchema.parse(await params);
    const { expectedAttemptId, expectedTripId, reason } = withdrawAssignmentSchema.parse(
        await readJsonBody(request),
    );

    const body: WithdrawAssignmentResponse = {
        success: true,
        // An empty reason is no reason
        data: await withdrawAssignment({
            orderId,
            adminId,
            expectedAttemptId,
            expectedTripId,
            reason: reason || null,
        }),
    };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await runWithdraw(request, context).catch(handleApiError);
    // No browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
