import { connection } from "next/server";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { privateResponse } from "@/lib/private-response";
import { createStaffSchema } from "@/shared/_schemas/admin-staff.schema";
import { createStaff, getStaff } from "@/shared/_services/admin-staff.service";
import type { StaffMemberResponse, StaffResponse } from "@/shared/_types/admin-staff.types";

// Protected, staff with staff.manage

export function GET() {
    return privateResponse(async () => {
        // Without this the build runs the route too, and logs an error that isn't real
        await connection();
        await requireAdmin("staff.manage");
        const body: StaffResponse = { success: true, data: await getStaff() };
        return Response.json(body);
    });
}

export function POST(request: Request) {
    return privateResponse(async () => {
        const owner = await requireAdminMutation("staff.manage");
        const data = createStaffSchema.parse(await readJsonBody(request));
        const body: StaffMemberResponse = { success: true, data: await createStaff(owner, data) };
        return Response.json(body, { status: 201 });
    });
}
