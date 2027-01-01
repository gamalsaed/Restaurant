import { revalidateTag } from "next/cache";
import { connection, type NextRequest } from "next/server";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import {
    categoriesOrderSchema,
    categoryChangesSchema,
    categoryIdSchema,
    categorySchema,
} from "@/shared/_schemas/admin-categories.schema";
import {
    createCategory,
    getAdminCategories,
    reorderCategories,
    updateCategory,
} from "@/shared/_services/admin-categories.service";
import type {
    AdminCategoriesResponse,
    AdminCategoryResponse,
} from "@/shared/_types/admin-categories.types";

// Protected, staff with menu.manage

// The next customer gets the new menu. updateTag only works in Server Actions
const refreshMenu = () => revalidateTag("categories", { expire: 0 });

async function listCategories() {
    await requireAdmin("menu.manage");

    const body: AdminCategoriesResponse = { success: true, data: await getAdminCategories() };
    return Response.json(body);
}

async function addCategory(request: NextRequest) {
    const admin = await requireAdminMutation("menu.manage");
    const data = categorySchema.parse(await readJsonBody(request));

    const body: AdminCategoryResponse = { success: true, data: await createCategory(admin, data) };
    refreshMenu();
    return Response.json(body, { status: 201 });
}

async function editCategory(request: NextRequest) {
    const admin = await requireAdminMutation("menu.manage");
    const id = categoryIdSchema.parse(request.nextUrl.searchParams.get("id"));
    const changes = categoryChangesSchema.parse(await readJsonBody(request));

    const body: AdminCategoryResponse = { success: true, data: await updateCategory(admin, id, changes) };
    refreshMenu();
    return Response.json(body);
}

async function orderCategories(request: NextRequest) {
    const admin = await requireAdminMutation("menu.manage");
    const order = categoriesOrderSchema.parse(await readJsonBody(request));

    const body: AdminCategoriesResponse = { success: true, data: await reorderCategories(admin, order) };
    refreshMenu();
    return Response.json(body);
}

export async function GET() {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listCategories().catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function POST(request: NextRequest) {
    const response = await addCategory(request).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function PATCH(request: NextRequest) {
    const response = await editCategory(request).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function PUT(request: NextRequest) {
    const response = await orderCategories(request).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
