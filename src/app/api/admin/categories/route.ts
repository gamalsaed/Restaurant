import { revalidateTag } from "next/cache";
import { connection, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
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

// Protected, admins only

// Broken JSON becomes null, so it fails validation instead of giving a 500
const readBody = (request: NextRequest) => request.json().catch(() => null);

// The next customer gets the new menu. updateTag only works in Server Actions
const refreshMenu = () => revalidateTag("categories", { expire: 0 });

async function listCategories() {
    await requireAdmin();

    const body: AdminCategoriesResponse = { success: true, data: await getAdminCategories() };
    return Response.json(body);
}

async function addCategory(request: NextRequest) {
    await requireAdmin();
    const data = categorySchema.parse(await readBody(request));

    const body: AdminCategoryResponse = { success: true, data: await createCategory(data) };
    refreshMenu();
    return Response.json(body, { status: 201 });
}

async function editCategory(request: NextRequest) {
    await requireAdmin();
    const id = categoryIdSchema.parse(request.nextUrl.searchParams.get("id"));
    const changes = categoryChangesSchema.parse(await readBody(request));

    const body: AdminCategoryResponse = { success: true, data: await updateCategory(id, changes) };
    refreshMenu();
    return Response.json(body);
}

async function orderCategories(request: NextRequest) {
    await requireAdmin();
    const { ids } = categoriesOrderSchema.parse(await readBody(request));

    const body: AdminCategoriesResponse = { success: true, data: await reorderCategories(ids) };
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
