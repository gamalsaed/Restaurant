import { adminOrderParamsSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";
import { replaceDriverSchema } from "@/features/admin-orders/_schemas/admin-order-drivers.schema";
import { replaceDriver } from "@/features/admin-orders/_services/admin-order-drivers.service";
import type { ReplaceDriverResponse } from "@/features/admin-orders/_types/admin-order-drivers.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/orders/[orderId]/replace-driver">;

// Protected, staff with orders.process

async function runReplaceDriver(request: Request, { params }: Context) {
    const { id: adminId } = await requireAdminMutation("orders.process");

    const { orderId } = adminOrderParamsSchema.parse(await params);
    const { driverId, expectedAttemptId, reason } = replaceDriverSchema.parse(await readJsonBody(request));

    const body: ReplaceDriverResponse = {
        success: true,
        // An empty reason is no reason
        data: await replaceDriver({ orderId, adminId, driverId, expectedAttemptId, reason: reason || null }),
    };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await runReplaceDriver(request, context).catch(handleApiError);
    // Phone numbers: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
