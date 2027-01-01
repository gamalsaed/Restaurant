import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { adminCustomersQuerySchema } from "@/features/admin-customers/_schemas/admin-customers.schema";
import { getAdminCustomers } from "@/features/admin-customers/_services/admin-customers.service";
import type {
    AdminCustomersErrorResponse,
    AdminCustomersResponse,
} from "@/features/admin-customers/_types/admin-customers.types";
import { requireAdmin } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";

// Protected, staff with customers.manage

async function listCustomers({ nextUrl }: NextRequest) {
    await requireAdmin("customers.manage");

    const query = adminCustomersQuerySchema.safeParse(Object.fromEntries(nextUrl.searchParams));
    if (!query.success) {
        const { fieldErrors: fields } = z.flattenError(query.error);
        const body: AdminCustomersErrorResponse = { error: "Invalid data", fields };
        return Response.json(body, { status: 400 });
    }

    const body: AdminCustomersResponse = { success: true, ...(await getAdminCustomers(query.data)) };
    return Response.json(body);
}

export async function GET(request: NextRequest) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listCustomers(request).catch(handleApiError);
    // Customer data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
