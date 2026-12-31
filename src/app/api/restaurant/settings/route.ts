import { connection } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { getPublicRestaurantSettings } from "@/shared/_services/public-restaurant-settings.service";
import type { PublicRestaurantSettingsResponse } from "@/shared/_types/restaurant-settings.types";

// Public: guests read it before they sign in

async function getSettings() {
    const body: PublicRestaurantSettingsResponse = {
        success: true,
        data: await getPublicRestaurantSettings(),
    };
    return Response.json(body);
}

export async function GET() {
    // Read on every request. Without this the build could run the route and keep its answer
    await connection();
    const response = await getSettings().catch(handleApiError);
    // An old copy could show a closed restaurant as open
    response.headers.set("Cache-Control", "no-store");
    return response;
}
