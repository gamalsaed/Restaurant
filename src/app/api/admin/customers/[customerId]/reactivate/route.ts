import {
    accountActionSchema,
    adminCustomerParamsSchema,
} from "@/features/admin-customers/_schemas/admin-customers.schema";
import { changeCustomerAccount } from "@/features/admin-customers/_services/admin-customers.service";
import type { AdminCustomerAccountResponse } from "@/features/admin-customers/_types/admin-customers.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/customers/[customerId]/reactivate">;

// Protected, staff with customers.manage

async function runReactivate(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("customers.manage");

    const { customerId } = adminCustomerParamsSchema.parse(await params);
    const { expected } = accountActionSchema.parse(await readJsonBody(request));

    const body: AdminCustomerAccountResponse = {
        success: true,
        data: await changeCustomerAccount(admin, customerId, { action: "reactivate", expected }),
    };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await runReactivate(request, context).catch(handleApiError);
    // Private data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
