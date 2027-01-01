import { requireAdminMutation } from "@/lib/api-auth";
import { saveUploadedImage } from "@/lib/image-upload";
import { privateResponse } from "@/lib/private-response";
import type { ProductImageResponse } from "@/shared/_types/admin-products.types";
import { homePhotoSize } from "@/shared/_utils/product-image.utils";

// Protected, staff with home.manage. The body is the picture itself, JPEG or PNG

export function POST(request: Request) {
    return privateResponse(async () => {
        await requireAdminMutation("home.manage");
        const imageUrl = await saveUploadedImage(request, "home", homePhotoSize);
        const body: ProductImageResponse = { success: true, data: { imageUrl } };
        return Response.json(body, { status: 201 });
    });
}
