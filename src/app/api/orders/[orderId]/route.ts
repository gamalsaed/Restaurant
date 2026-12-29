import { connection } from "next/server";
import { requireCustomer } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";
import { customerOrderParamsSchema } from "@/shared/_schemas/customer-order.schema";
import { getCustomerOrderDetails } from "@/shared/_services/customer-order.service";
import type { CustomerOrderDetailsResponse } from "@/shared/_types/customer-order.types";

type Context = RouteContext<"/api/orders/[orderId]">;

// Protected, customers only

async function getOrder({ params }: Context) {
    const { id: customerId } = await requireCustomer();

    const { orderId } = customerOrderParamsSchema.parse(await params);
    const body: CustomerOrderDetailsResponse = {
        success: true,
        data: await getCustomerOrderDetails(customerId, orderId),
    };
    return Response.json(body);
}

export async function GET(_request: Request, context: Context) {
    // Never run it during the build
    await connection();
    const response = await getOrder(context).catch(handleApiError);
    // Private data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
