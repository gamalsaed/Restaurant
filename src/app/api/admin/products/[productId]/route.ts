import { revalidateTag } from "next/cache";
import { connection } from "next/server";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { productChangesSchema, productParamsSchema } from "@/shared/_schemas/admin-products.schema";
import { getAdminProduct, updateProduct } from "@/shared/_services/admin-products.service";
import type { AdminProductResponse } from "@/shared/_types/admin-products.types";

type Context = RouteContext<"/api/admin/products/[productId]">;

// Protected, staff with menu.manage

async function showProduct({ params }: Context) {
    await requireAdmin("menu.manage");
    const { productId } = productParamsSchema.parse(await params);

    const body: AdminProductResponse = { success: true, data: await getAdminProduct(productId) };
    return Response.json(body);
}

async function editProduct(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("menu.manage");
    const { productId } = productParamsSchema.parse(await params);
    const changes = productChangesSchema.parse(await readJsonBody(request));

    const body: AdminProductResponse = { success: true, data: await updateProduct(admin, productId, changes) };
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    return Response.json(body);
}

export async function GET(_request: Request, context: Context) {
    // The same as the list: never run it during the build
    await connection();
    const response = await showProduct(context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function PATCH(request: Request, context: Context) {
    const response = await editProduct(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
