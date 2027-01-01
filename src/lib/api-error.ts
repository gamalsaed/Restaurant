import { z } from "zod";
import {
    CheckoutError,
    ConflictError,
    DeliveryPricingError,
    type DeliveryPricingErrorCode,
    type DeliveryQuoteProblem,
    ServiceError,
} from "@/shared/_utils/service-error.utils";

// The setup and the provider stay private, so several codes share one answer
const pricingAnswers: Record<DeliveryPricingErrorCode, [number, DeliveryQuoteProblem]> = {
    NO_ROUTE: [422, "NO_ROUTE"],
    INVALID_CUSTOMER_LOCATION: [422, "ADDRESS_LOCATION_INVALID"],
    ROUTING_RATE_LIMITED: [429, "ROUTING_RATE_LIMITED"],
    ROUTING_TIMEOUT: [503, "ROUTING_TIMEOUT"],
    ROUTING_UNAVAILABLE: [503, "ROUTING_UNAVAILABLE"],
    ROUTING_INVALID_RESPONSE: [503, "ROUTING_UNAVAILABLE"],
    ROUTING_NOT_CONFIGURED: [500, "DELIVERY_PRICING_UNAVAILABLE"],
    ROUTING_ACCESS_DENIED: [500, "DELIVERY_PRICING_UNAVAILABLE"],
    ROUTING_REQUEST_REJECTED: [500, "DELIVERY_PRICING_UNAVAILABLE"],
    INVALID_RESTAURANT_LOCATION: [500, "DELIVERY_PRICING_UNAVAILABLE"],
    INVALID_PRICING_CONFIGURATION: [500, "DELIVERY_PRICING_UNAVAILABLE"],
    INVALID_DISTANCE: [500, "DELIVERY_PRICING_UNAVAILABLE"],
    INVALID_DELIVERY_FEE: [500, "DELIVERY_PRICING_UNAVAILABLE"],
};

// The message is sent to the client, so keep private details out of it
export class ApiError extends Error {
    constructor(
        public readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = "ApiError";
    }
}

export function handleApiError(error: unknown) {
    if (error instanceof ApiError) {
        return Response.json({ error: error.message }, { status: error.status });
    }

    if (error instanceof z.ZodError) {
        return Response.json({ error: "Invalid data" }, { status: 400 });
    }

    if (error instanceof ServiceError) {
        const status = error.code === "not-found" ? 404 : 422;
        return Response.json({ error: error.message }, { status });
    }

    if (error instanceof ConflictError) {
        return Response.json({ error: error.message, code: error.code }, { status: 409 });
    }

    if (error instanceof CheckoutError) {
        const { message, code, itemIndex, minimumOrderAmount } = error;
        const status = code === "COUPON_RATE_LIMITED" ? 429 : 422;
        return Response.json({ error: message, code, itemIndex, minimumOrderAmount }, { status });
    }

    if (error instanceof DeliveryPricingError) {
        const [status, code] = pricingAnswers[error.code];
        // The owner has to fix these, so leave a trace. Only the code
        if (status === 500) console.error("Delivery pricing failed", error.code);
        const headers =
            status === 429 ? { "Retry-After": String(error.retryAfter ?? 60) } : undefined;
        return Response.json({ error: error.message, code }, { status, headers });
    }

    console.error("API request failed", error instanceof Error ? error.name : "Unknown error");
    return Response.json({ error: "Something went wrong" }, { status: 500 });
}

// Address and delivery problems have no code in the other APIs, but checkout has to tell them apart
export function handleCheckoutError(error: unknown) {
    const response = handleApiError(error);
    if (!(error instanceof ServiceError)) return response;

    return Response.json({ error: error.message, code: error.code }, { status: response.status });
}
