import { connection } from "next/server";
import {
    adminCustomerParamsSchema,
    updateAdminCustomerSchema,
} from "@/features/admin-customers/_schemas/admin-customers.schema";
import {
    getAdminCustomer,
    updateAdminCustomer,
} from "@/features/admin-customers/_services/admin-customers.service";
import type {
    AdminCustomerResponse,
    AdminCustomerUpdateResponse,
} from "@/features/admin-customers/_types/admin-customers.types";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/customers/[customerId]">;

// Protected, staff with customers.manage

async function getCustomer({ params }: Context) {
    const admin = await requireAdmin("customers.manage");

    const { customerId } = adminCustomerParamsSchema.parse(await params);
    const body: AdminCustomerResponse = {
        success: true,
        data: await getAdminCustomer(admin.id, customerId),
    };
    return Response.json(body);
}

async function editCustomer(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("customers.manage");
    const { customerId } = adminCustomerParamsSchema.parse(await params);
    const changes = updateAdminCustomerSchema.parse(await readJsonBody(request));

    const body: AdminCustomerUpdateResponse = {
        success: true,
        data: await updateAdminCustomer(admin, customerId, changes),
    };
    return Response.json(body);
}

export async function GET(_request: Request, context: Context) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await getCustomer(context).catch(handleApiError);
    // Customer data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function PATCH(request: Request, context: Context) {
    const response = await editCustomer(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
