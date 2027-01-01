import { requireAdminMutation } from "@/lib/api-auth";
import { saveUploadedImage } from "@/lib/image-upload";
import { privateResponse } from "@/lib/private-response";
import type { ProductImageResponse } from "@/shared/_types/admin-products.types";

// Protected, staff with menu.manage. The body is the picture itself, JPEG or PNG

export function POST(request: Request) {
    return privateResponse(async () => {
        await requireAdminMutation("menu.manage");
        const body: ProductImageResponse = { success: true, data: { imageUrl: await saveUploadedImage(request) } };
        return Response.json(body, { status: 201 });
    });
}
