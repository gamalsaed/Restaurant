import {
    deliveryTripParamsSchema,
    dispatchTripSchema,
} from "@/features/admin-orders/_schemas/admin-delivery-trips.schema";
import { dispatchTrip } from "@/features/admin-orders/_services/admin-delivery-trips.service";
import type { DispatchTripResponse } from "@/features/admin-orders/_types/admin-delivery-trips.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/delivery-trips/[tripId]/dispatch">;

// Protected, staff with orders.process

async function runDispatch(request: Request, { params }: Context) {
    const { id: adminId } = await requireAdminMutation("orders.process");

    const { tripId } = deliveryTripParamsSchema.parse(await params);
    const { expectedAttemptIds } = dispatchTripSchema.parse(await readJsonBody(request));

    const body: DispatchTripResponse = {
        success: true,
        data: await dispatchTrip({ tripId, adminId, expectedAttemptIds }),
    };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await runDispatch(request, context).catch(handleApiError);
    // No browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
