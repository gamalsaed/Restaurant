import { requireAdminMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { ApiError, handleCheckoutError } from "@/lib/api-error";
import { can } from "@/lib/permissions";
import { manualOrderSchema } from "@/shared/_schemas/manual-order.schema";
import { manualOrder } from "@/shared/_services/manual-order.service";

// Protected. Looking up a phone or selecting an existing buyer also requires customer access.
async function run(request: Request) {
  const user = await requireAdminMutation("orders.process");
  const data = manualOrderSchema.parse(await readJsonBody(request));
  if ((data.action === "lookup" || data.buyer.id) && !can(user.role, "customers.manage")) {
    throw new ApiError(403, "Forbidden");
  }
  const result = await manualOrder(user.id, data);
  const created = "replayed" in result && !result.replayed;
  return Response.json({ data: result }, { status: created ? 201 : 200 });
}

export async function POST(request: Request) {
  const response = await run(request).catch(handleCheckoutError);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
