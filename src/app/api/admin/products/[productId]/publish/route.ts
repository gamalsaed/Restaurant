import { revalidateTag } from "next/cache";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { productParamsSchema, productPublishSchema } from "@/shared/_schemas/admin-products.schema";
import { publishProduct } from "@/shared/_services/admin-products.service";
import type { AdminProductResponse } from "@/shared/_types/admin-products.types";

type Context = RouteContext<"/api/admin/products/[productId]/publish">;

// Protected, staff with menu.manage. With "product" in the body it saves those changes in the same step

async function publish(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("menu.manage");
    const { productId } = productParamsSchema.parse(await params);
    const { updatedAt, product } = productPublishSchema.parse(await readJsonBody(request));

    const body: AdminProductResponse = { success: true, data: await publishProduct(admin, productId, updatedAt, product) };
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await publish(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
