import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import {
    adminDriversQuerySchema,
    createDriverSchema,
} from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import { createDriver, getAdminDrivers } from "@/features/admin-drivers/_services/admin-drivers.service";
import type {
    AdminDriversErrorResponse,
    AdminDriversResponse,
    CreateDriverErrorResponse,
    CreateDriverResponse,
} from "@/features/admin-drivers/_types/admin-drivers.types";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

// Protected, staff with drivers.manage

async function listDrivers({ nextUrl }: NextRequest) {
    await requireAdmin("drivers.manage");

    const query = adminDriversQuerySchema.safeParse(Object.fromEntries(nextUrl.searchParams));
    if (!query.success) {
        const { fieldErrors: fields } = z.flattenError(query.error);
        const body: AdminDriversErrorResponse = { error: "Invalid data", fields };
        return Response.json(body, { status: 400 });
    }

    const body: AdminDriversResponse = { success: true, ...(await getAdminDrivers(query.data)) };
    return Response.json(body);
}

async function addDriver(request: NextRequest) {
    const admin = await requireAdminMutation("drivers.manage");

    const driver = createDriverSchema.safeParse(await readJsonBody(request));
    if (!driver.success) {
        const { fieldErrors: fields } = z.flattenError(driver.error);
        const body: CreateDriverErrorResponse = { error: "Invalid data", fields };
        return Response.json(body, { status: 400 });
    }

    const body: CreateDriverResponse = { success: true, data: await createDriver(admin, driver.data) };
    return Response.json(body, { status: 201 });
}

export async function POST(request: NextRequest) {
    const response = await addDriver(request).catch(handleApiError);
    // Drivers' contact details: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function GET(request: NextRequest) {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await listDrivers(request).catch(handleApiError);
    // Drivers' contact details: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
