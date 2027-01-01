import { revalidateTag } from "next/cache";
import { connection } from "next/server";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { privateResponse } from "@/lib/private-response";
import { updateHomeSchema } from "@/shared/_schemas/home-content.schema";
import { getAdminHome, saveHome } from "@/shared/_services/admin-home.service";
import type { AdminHomeResponse } from "@/shared/_types/home-content.types";

// Protected, staff with home.manage

export function GET() {
    return privateResponse(async () => {
        // Without this the build runs the route too, and logs an error that isn't real
        await connection();
        await requireAdmin("home.manage");
        const body: AdminHomeResponse = { success: true, data: await getAdminHome() };
        return Response.json(body);
    });
}

export function PATCH(request: Request) {
    return privateResponse(async () => {
        const admin = await requireAdminMutation("home.manage");
        const update = updateHomeSchema.parse(await readJsonBody(request));
        const body: AdminHomeResponse = { success: true, data: await saveHome(admin, update) };
        // The next customer gets the new page. updateTag only works in Server Actions
        revalidateTag("home", { expire: 0 });
        return Response.json(body);
    });
}
