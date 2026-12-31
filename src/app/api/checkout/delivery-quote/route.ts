import { getDeliveryQuote } from "@/features/delivery-pricing/_services/delivery-quote.service";
import { deliveryQuoteRequestSchema } from "@/features/delivery-pricing/_schemas/delivery-quote.schema";
import type { DeliveryQuoteResponse } from "@/features/delivery-pricing/_types/delivery-pricing.types";
import { requireCustomerMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleCheckoutError } from "@/lib/api-error";
import { getOpenRestaurant } from "@/shared/_services/open-restaurant.service";

// Protected, customers only

async function runDeliveryQuote(request: Request) {
    const { id: customerId } = await requireCustomerMutation();
    const { addressId } = deliveryQuoteRequestSchema.parse(await readJsonBody(request));

    // No routing request is spent while no order can be placed
    await getOpenRestaurant();
    const quote = await getDeliveryQuote({ customerId, addressId });

    // Picked one by one, the quote also has the restaurant's location and prices
    return Response.json({
        success: true,
        data: {
            addressId,
            addressVersion: quote.addressVersion,
            pricingSource: quote.pricingSource,
            distanceMeters: quote.distanceMeters,
            deliveryFee: quote.deliveryFee.toFixed(2),
        },
    } satisfies DeliveryQuoteResponse);
}

export async function POST(request: Request) {
    const response = await runDeliveryQuote(request).catch(handleCheckoutError);
    // Private data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
