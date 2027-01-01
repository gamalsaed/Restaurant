import { connection } from "next/server";
import {
    adminDriverParamsSchema,
    updateDriverSchema,
} from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import {
    getAdminDriver,
    updateAdminDriver,
} from "@/features/admin-drivers/_services/admin-drivers.service";
import type {
    AdminDriverResponse,
    AdminDriverUpdateResponse,
} from "@/features/admin-drivers/_types/admin-drivers.types";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

type Context = RouteContext<"/api/admin/drivers/[driverId]">;

// Protected, staff with drivers.manage

async function getDriver({ params }: Context) {
    await requireAdmin("drivers.manage");

    const { driverId } = adminDriverParamsSchema.parse(await params);
    const body: AdminDriverResponse = { success: true, data: await getAdminDriver(driverId) };
    return Response.json(body);
}

async function editDriver(request: Request, { params }: Context) {
    const admin = await requireAdminMutation("drivers.manage");

    const { driverId } = adminDriverParamsSchema.parse(await params);
    const changes = updateDriverSchema.parse(await readJsonBody(request));
    const body: AdminDriverUpdateResponse = {
        success: true,
        data: await updateAdminDriver(admin, driverId, changes),
    };
    return Response.json(body);
}

export async function GET(_request: Request, context: Context) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await getDriver(context).catch(handleApiError);
    // Drivers' contact details: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function PATCH(request: Request, context: Context) {
    const response = await editDriver(request, context).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
