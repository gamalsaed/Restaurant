import { revalidateTag } from "next/cache";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { productParamsSchema, productVersionSchema } from "@/shared/_schemas/admin-products.schema";
import { verifyProductPrice } from "@/shared/_services/admin-products.service";
import type { AdminProductResponse } from "@/shared/_types/admin-products.types";

type Context = RouteContext<"/api/admin/products/[productId]/verify-price">;

// Protected, staff with menu.manage

async function verifyPrice(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("menu.manage");
    const { productId } = productParamsSchema.parse(await params);
    const { updatedAt } = productVersionSchema.parse(await readJsonBody(request));

    const body: AdminProductResponse = { success: true, data: await verifyProductPrice(admin, productId, updatedAt) };
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await verifyPrice(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
