import { revalidateTag } from "next/cache";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { productParamsSchema, productVersionSchema } from "@/shared/_schemas/admin-products.schema";
import { archiveProduct } from "@/shared/_services/admin-products.service";
import type { AdminProductResponse } from "@/shared/_types/admin-products.types";

type Context = RouteContext<"/api/admin/products/[productId]/archive">;

// Protected, staff with menu.manage

async function archive(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("menu.manage");
    const { productId } = productParamsSchema.parse(await params);
    const { updatedAt } = productVersionSchema.parse(await readJsonBody(request));

    const body: AdminProductResponse = { success: true, data: await archiveProduct(admin, productId, updatedAt) };
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await archive(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
