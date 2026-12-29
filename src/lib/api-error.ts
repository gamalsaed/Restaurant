import { z } from "zod";
import { CheckoutError, ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";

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
        return Response.json({ error: message, code, itemIndex, minimumOrderAmount }, { status: 422 });
    }

    console.error("API request failed", error);
    return Response.json({ error: "Something went wrong" }, { status: 500 });
}
