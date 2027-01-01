import { requireCustomerMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { handleCheckoutError } from "@/lib/api-error";
import { couponPreviewSchema } from "@/shared/_schemas/coupon.schema";
import { previewCoupon } from "@/shared/_services/coupon.service";
import type { CouponPreviewResponse } from "@/shared/_types/coupon.types";

// Protected, customers only. What a coupon would take off this cart

async function runCouponPreview(request: Request) {
    const { id: customerId } = await requireCustomerMutation();
    const { couponCode, items } = couponPreviewSchema.parse(await readJsonBody(request));

    return Response.json({
        success: true,
        data: await previewCoupon({ customerId, couponCode, items }),
    } satisfies CouponPreviewResponse);
}

export async function POST(request: Request) {
    const response = await runCouponPreview(request).catch(handleCheckoutError);
    // Private data: no browser or proxy may keep a copy, not even of an error
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
