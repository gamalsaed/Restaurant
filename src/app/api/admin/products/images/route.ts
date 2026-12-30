import { requireAdminMutation } from "@/lib/api-auth";
import { ApiError, handleApiError } from "@/lib/api-error";
import { convertProductImage, isImageStorageReady, uploadProductImage } from "@/shared/_services/product-image.service";
import type { ProductImageResponse } from "@/shared/_types/admin-products.types";
import { looksLikeImage, maxImageBytes } from "@/shared/_utils/product-image.utils";

// Protected, admins only. The body is the picture itself, JPEG or PNG. It's stored as WebP

// Stops at the limit instead of reading a huge file to the end. The size a client says can be wrong
async function readImage(request: Request) {
    const reader = request.body?.getReader();
    const file = new Uint8Array(maxImageBytes);
    let size = 0;
    for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
        if (size + part.value.length > maxImageBytes) {
            await reader?.cancel();
            throw new ApiError(413, "The image is too big");
        }
        file.set(part.value, size);
        size += part.value.length;
    }
    return file.slice(0, size);
}

async function addImage(request: Request) {
    await requireAdminMutation();
    if (!isImageStorageReady()) throw new ApiError(503, "Image uploads are not set up");

    const file = await readImage(request);
    if (!looksLikeImage(file)) throw new ApiError(415, "Only JPEG and PNG are supported");

    const photo = await convertProductImage(file);
    if (photo === "too-big") throw new ApiError(413, "The image is too big");
    if (photo === "broken") throw new ApiError(415, "The image is damaged");

    const body: ProductImageResponse = { success: true, data: { imageUrl: await uploadProductImage(photo) } };
    return Response.json(body, { status: 201 });
}

export async function POST(request: Request) {
    const response = await addImage(request).catch(handleApiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}
