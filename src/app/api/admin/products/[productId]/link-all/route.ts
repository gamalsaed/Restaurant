import { revalidateTag } from "next/cache";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { linkAllSchema, productParamsSchema } from "@/shared/_schemas/admin-products.schema";
import { linkExtraToAll } from "@/shared/_services/admin-product-options.service";
import type { LinkAllResponse } from "@/shared/_types/admin-products.types";

type Context = RouteContext<"/api/admin/products/[productId]/link-all">;

// Protected, staff with menu.manage. Offers an add-on with every product. Sending it again changes nothing

async function linkAll(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("menu.manage");
    const { productId } = productParamsSchema.parse(await params);
    const { exceptId } = linkAllSchema.parse(await readJsonBody(request));

    const body: LinkAllResponse = { success: true, data: { linked: await linkExtraToAll(admin, productId, exceptId) } };
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await linkAll(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
