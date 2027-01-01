import { revalidateTag } from "next/cache";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { categoryParamsSchema, categoryStatusSchema } from "@/shared/_schemas/admin-categories.schema";
import { setCategoryStatus } from "@/shared/_services/admin-categories.service";
import type { AdminCategoryResponse } from "@/shared/_types/admin-categories.types";

type Context = RouteContext<"/api/admin/categories/[categoryId]/status">;

// Protected, staff with menu.manage

async function changeStatus(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("menu.manage");
    const { categoryId } = categoryParamsSchema.parse(await params);
    const status = categoryStatusSchema.parse(await readJsonBody(request));

    const body: AdminCategoryResponse = { success: true, data: await setCategoryStatus(admin, categoryId, status) };
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    return Response.json(body);
}

export async function PATCH(request: Request, context: Context) {
    const response = await changeStatus(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
