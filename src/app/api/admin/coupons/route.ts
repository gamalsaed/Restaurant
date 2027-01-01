import { connection } from "next/server";
import { requireAdmin, requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { privateResponse } from "@/lib/private-response";
import { createCouponSchema } from "@/shared/_schemas/admin-coupons.schema";
import { createCoupon, getCoupons } from "@/shared/_services/admin-coupons.service";
import type { CouponResponse, CouponsResponse } from "@/shared/_types/admin-coupons.types";

// Protected, staff with coupons.manage

export function GET() {
    return privateResponse(async () => {
        // Without this the build runs the route too, and logs an error that isn't real
        await connection();
        await requireAdmin("coupons.manage");
        const body: CouponsResponse = { success: true, data: await getCoupons() };
        return Response.json(body);
    });
}

export function POST(request: Request) {
    return privateResponse(async () => {
        const admin = await requireAdminMutation("coupons.manage");
        const data = createCouponSchema.parse(await readJsonBody(request));
        const body: CouponResponse = { success: true, data: await createCoupon(admin, data) };
        return Response.json(body, { status: 201 });
    });
}
