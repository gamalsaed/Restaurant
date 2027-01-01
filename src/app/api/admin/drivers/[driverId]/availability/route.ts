import {
    adminDriverParamsSchema,
    driverAvailabilitySchema,
} from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import { updateDriverAvailability } from "@/features/admin-drivers/_services/admin-drivers.service";
import type { AdminDriverAvailabilityResponse } from "@/features/admin-drivers/_types/admin-drivers.types";
import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/drivers/[driverId]/availability">;

// Protected, staff with drivers.manage

async function changeAvailability(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("drivers.manage");

    const { driverId } = adminDriverParamsSchema.parse(await params);
    const data = driverAvailabilitySchema.parse(await readJsonBody(request));

    const body: AdminDriverAvailabilityResponse = {
        success: true,
        data: await updateDriverAvailability(admin, driverId, data),
    };
    return Response.json(body);
}

export async function PATCH(request: Request, context: Context) {
    const response = await changeAvailability(request, context).catch(handleApiError);
    // Private data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
