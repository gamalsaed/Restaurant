import { ApiError } from "@/lib/api-error";

// No body counts as {}, so the schema decides if something is missing
export async function readJsonBody(request: Request): Promise<unknown> {
    const text = await request.text();
    if (!text) return {};

    const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (type !== "application/json") throw new ApiError(415, "Only JSON is supported");

    try {
        return JSON.parse(text);
    } catch {
        throw new ApiError(400, "Invalid data");
    }
}
