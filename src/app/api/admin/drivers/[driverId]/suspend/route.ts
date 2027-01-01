import { suspendCustomerSchema } from "@/features/admin-customers/_schemas/admin-customers.schema";
import { adminDriverParamsSchema } from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import { changeDriverAccount } from "@/features/admin-drivers/_services/admin-drivers.service";
import type { AdminDriverAccountResponse } from "@/features/admin-drivers/_types/admin-drivers.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/drivers/[driverId]/suspend">;

// Protected, staff with drivers.manage

async function runSuspend(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("drivers.manage");

    const { driverId } = adminDriverParamsSchema.parse(await params);
    const { reason, expected } = suspendCustomerSchema.parse(await readJsonBody(request));

    const body: AdminDriverAccountResponse = {
        success: true,
        data: await changeDriverAccount(admin, driverId, { action: "suspend", reason, expected }),
    };
    return Response.json(body);
}

export async function POST(request: Request, context: Context) {
    const response = await runSuspend(request, context).catch(handleApiError);
    // Private data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
