import { requireCustomerMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { ApiError, handleApiError } from "@/lib/api-error";
import { placeOrderSchema } from "@/shared/_schemas/place-order.schema";
import { placeOrder } from "@/shared/_services/place-order.service";
import type { PlaceOrderResponse } from "@/shared/_types/place-order.types";
import { ServiceError } from "@/shared/_utils/service-error.utils";

// Protected, customers only

async function runPlaceOrder(request: Request) {
    const { id: customerId } = await requireCustomerMutation();

    const body = placeOrderSchema.safeParse(await readJsonBody(request));
    if (!body.success) {
        const isKey = body.error.issues[0].path[0] === "submissionKey";
        throw isKey ? new ApiError(400, "The submission key must be a UUID") : body.error;
    }

    const { submissionKey, ...input } = body.data;
    const order = await placeOrder({ customerId, submissionKey, input });
    return Response.json({ success: true, data: order } satisfies PlaceOrderResponse, {
        status: order.replayed ? 200 : 201,
    });
}

function handleOrderError(error: unknown) {
    const response = handleApiError(error);
    if (!(error instanceof ServiceError)) return response;

    // Address and delivery problems have no code in the other APIs, but checkout has to tell them apart
    return Response.json({ error: error.message, code: error.code }, { status: response.status });
}

export async function POST(request: Request) {
    const response = await runPlaceOrder(request).catch(handleOrderError);
    // Private data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
