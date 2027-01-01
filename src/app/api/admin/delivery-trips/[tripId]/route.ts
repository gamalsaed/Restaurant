import { connection } from "next/server";
import { deliveryTripParamsSchema } from "@/features/admin-orders/_schemas/admin-delivery-trips.schema";
import { getDeliveryTrip } from "@/features/admin-orders/_services/admin-delivery-trips.service";
import type { AdminDeliveryTripResponse } from "@/features/admin-orders/_types/admin-delivery-trips.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/delivery-trips/[tripId]">;

// Protected, staff with orders.process

async function runGetTrip({ params }: Context) {
    await requireAdmin("orders.process");

    const { tripId } = deliveryTripParamsSchema.parse(await params);

    const body: AdminDeliveryTripResponse = { success: true, data: await getDeliveryTrip(tripId) };
    return Response.json(body);
}

export async function GET(_request: Request, context: Context) {
    // The same as the orders list: never run it during the build
    await connection();
    const response = await runGetTrip(context).catch(handleApiError);
    // Addresses: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
