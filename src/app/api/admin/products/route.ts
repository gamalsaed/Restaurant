import { revalidateTag } from "next/cache";
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";
import { adminProductsQuerySchema, newProductSchema } from "@/shared/_schemas/admin-products.schema";
import { createProduct, getAdminProducts } from "@/shared/_services/admin-products.service";
import type { AdminProductResponse, AdminProductsResponse } from "@/shared/_types/admin-products.types";

// Protected, staff with menu.manage

async function listProducts({ nextUrl }: NextRequest) {
    await requireAdmin("menu.manage");

    const query = adminProductsQuerySchema.safeParse(Object.fromEntries(nextUrl.searchParams));
    if (!query.success) {
        const { fieldErrors: fields } = z.flattenError(query.error);
        return Response.json({ error: "Invalid data", fields }, { status: 400 });
    }

    const body: AdminProductsResponse = { success: true, ...(await getAdminProducts(query.data)) };
    return Response.json(body);
}

async function addProduct(request: NextRequest) {
    const admin = await requireAdminMutation("menu.manage");
    const data = newProductSchema.parse(await readJsonBody(request));

    const body: AdminProductResponse = { success: true, data: await createProduct(admin, data) };
    // The customer menu has this tag, products included
    revalidateTag("categories", { expire: 0 });
    return Response.json(body, { status: 201 });
}

export async function GET(request: NextRequest) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listProducts(request).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function POST(request: NextRequest) {
    const response = await addProduct(request).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
