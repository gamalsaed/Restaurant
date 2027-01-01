import { connection } from "next/server";
import { z } from "zod";
import {
    updateSettingsSchema,
    type SettingsUpdate,
} from "@/features/admin-settings/_schemas/admin-settings.schema";
import {
    getAdminSettings,
    updateAdminSettings,
} from "@/features/admin-settings/_services/admin-settings.service";
import type {
    AdminSettingsErrorResponse,
    AdminSettingsResponse,
    AdminSettingsUpdateResponse,
} from "@/features/admin-settings/_types/admin-settings.types";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleApiError } from "@/lib/api-error";

// Protected, staff with settings.manage

async function getSettings() {
    await requireAdmin("settings.manage");

    const body: AdminSettingsResponse = { success: true, data: await getAdminSettings() };
    return Response.json(body);
}

async function editSettings(request: Request) {
    const admin = await requireAdminMutation("settings.manage");
    const sent = await readJsonBody(request);

    try {
        const update = updateSettingsSchema.parse(sent);
        const body: AdminSettingsUpdateResponse = {
            success: true,
            data: await updateAdminSettings(admin, update),
        };
        return Response.json(body);
    } catch (error) {
        if (!(error instanceof z.ZodError)) throw error;
        // Some rules need the saved values, so the service can refuse a field too. Name it either way
        const { fieldErrors: fields } = z.flattenError(error as z.ZodError<SettingsUpdate>);
        const body: AdminSettingsErrorResponse = { error: "Invalid data", fields };
        return Response.json(body, { status: 400 });
    }
}

export async function GET() {
    // Without this the build runs the route too, and logs an error that isn't real
    await connection();
    const response = await getSettings().catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}

export async function PATCH(request: Request) {
    const response = await editSettings(request).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
