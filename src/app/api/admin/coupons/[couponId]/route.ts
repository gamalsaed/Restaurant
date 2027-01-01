import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { privateResponse } from "@/lib/private-response";
import { couponParamsSchema, updateCouponSchema } from "@/shared/_schemas/admin-coupons.schema";
import { updateCoupon } from "@/shared/_services/admin-coupons.service";
import type { CouponResponse } from "@/shared/_types/admin-coupons.types";

type Context = RouteContext<"/api/admin/coupons/[couponId]">;

// Protected, staff with coupons.manage

export function PATCH(request: Request, { params }: Context) {
    return privateResponse(async () => {
        const admin = await requireAdminMutation("coupons.manage");
        const { couponId } = couponParamsSchema.parse(await params);
        const data = updateCouponSchema.parse(await readJsonBody(request));
        const body: CouponResponse = { success: true, data: await updateCoupon(admin, couponId, data) };
        return Response.json(body);
    });
}
