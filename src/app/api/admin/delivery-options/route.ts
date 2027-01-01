import { connection } from "next/server";
import { getDeliveryOptions } from "@/features/admin-orders/_services/delivery-options.service";
import type { DeliveryOptionsResponse } from "@/features/admin-orders/_types/admin-orders.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

// Protected, staff with orders.view

async function listOptions() {
    await requireAdmin("orders.view");

    const body: DeliveryOptionsResponse = { success: true, data: await getDeliveryOptions() };
    return Response.json(body);
}

export async function GET() {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listOptions().catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
