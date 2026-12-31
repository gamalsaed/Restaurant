import { handleApiError } from "@/lib/api-error";

// Private data: no browser or proxy may keep a copy, not even of an error
export async function privateResponse(action: () => Promise<Response>) {
  const response = await action().catch(handleApiError);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
