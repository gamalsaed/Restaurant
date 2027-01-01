import { adminOrderParamsSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { reassignDriverSchema } from "@/features/admin-orders/_schemas/admin-order-drivers.schema";
import { reassignDriver } from "@/features/admin-orders/_services/admin-order-drivers.service";
import type { AssignDriverResponse } from "@/features/admin-orders/_types/admin-order-drivers.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/orders/[orderId]/reassign">;

// Protected, staff with orders.process

async function runReassignDriver(request: Request, { params }: Context) {
    const { id: adminId } = await requireAdminMutation("orders.process");

    const { orderId } = adminOrderParamsSchema.parse(await params);
    const { driverId, expectedAttemptId } = reassignDriverSchema.parse(await readJsonBody(request));

    const body: AssignDriverResponse = {
        success: true,
        data: await reassignDriver({ orderId, adminId, driverId, expectedAttemptId }),
    };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await runReassignDriver(request, context).catch(handleApiError);
    // Phone numbers: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
