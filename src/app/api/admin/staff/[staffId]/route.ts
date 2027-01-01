import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { privateResponse } from "@/lib/private-response";
import { staffParamsSchema, updateStaffSchema } from "@/shared/_schemas/admin-staff.schema";
import { updateStaff } from "@/shared/_services/admin-staff.service";
import type { StaffMemberResponse } from "@/shared/_types/admin-staff.types";

type Context = RouteContext<"/api/admin/staff/[staffId]">;

// Protected, staff with staff.manage

export function PATCH(request: Request, { params }: Context) {
    return privateResponse(async () => {
        const owner = await requireAdminMutation("staff.manage");
        const { staffId } = staffParamsSchema.parse(await params);
        const data = updateStaffSchema.parse(await readJsonBody(request));
        const body: StaffMemberResponse = { success: true, data: await updateStaff(owner, staffId, data) };
        return Response.json(body);
    });
}
