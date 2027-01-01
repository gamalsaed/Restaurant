import { revalidateTag } from "next/cache";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { newPublishedProductSchema } from "@/shared/_schemas/admin-products.schema";
import { createProduct } from "@/shared/_services/admin-products.service";
import type { AdminProductResponse } from "@/shared/_types/admin-products.types";

// Protected, staff with menu.manage. Adds a product and publishes it in one step

async function addPublishedProduct(request: Request) {
    const admin = await requireAdminMutation("menu.manage");
    const data = newPublishedProductSchema.parse(await readJsonBody(request));

    const body: AdminProductResponse = { success: true, data: await createProduct(admin, data, { isPublished: true }) };
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    return Response.json(body, { status: 201 });
}

export async function POST(request: Request) {
    const response = await addPublishedProduct(request).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
