import { connection } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";
import { getLinkableExtras } from "@/shared/_services/admin-product-options.service";
import type { ProductExtrasResponse } from "@/shared/_types/admin-products.types";

// Protected, staff with menu.manage. The add-ons a product can offer

async function listExtras() {
    await requireAdmin("menu.manage");
    const body: ProductExtrasResponse = { success: true, data: await getLinkableExtras() };
    return Response.json(body);
}

export async function GET() {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listExtras().catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
