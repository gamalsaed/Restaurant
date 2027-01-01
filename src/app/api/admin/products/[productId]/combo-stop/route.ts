import { revalidateTag } from "next/cache";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { comboDecisionSchema, productParamsSchema } from "@/shared/_schemas/admin-products.schema";
import { getAdminProduct } from "@/shared/_services/admin-products.service";
import { decideCombo } from "@/shared/_services/combo-stop.service";
import type { AdminProductResponse } from "@/shared/_types/admin-products.types";

type Context = RouteContext<"/api/admin/products/[productId]/combo-stop">;

// Protected, staff with menu.manage. What to do with a combo that stopped because an item was missing

async function decide(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("menu.manage");
    const { productId } = productParamsSchema.parse(await params);
    const decision = comboDecisionSchema.parse(await readJsonBody(request));

    await decideCombo(productId, decision, admin.id);
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    const body: AdminProductResponse = { success: true, data: await getAdminProduct(productId) };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await decide(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
