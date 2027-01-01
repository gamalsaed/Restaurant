import { requireDriverMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { privateResponse } from "@/lib/private-response";
import { deliverySuccessSchema, driverOrderParamsSchema } from "@/shared/_schemas/driver-orders.schema";
import { confirmDelivery } from "@/shared/_services/driver-outcome.service";

type Context = RouteContext<"/api/driver/orders/[attemptId]/deliver">;

// Protected, drivers only
export function POST(request: Request, { params }: Context) {
  return privateResponse(async () => {
    const { id } = await requireDriverMutation();
    const { attemptId } = driverOrderParamsSchema.parse(await params);
    deliverySuccessSchema.parse(await readJsonBody(request));
    return Response.json(await confirmDelivery(id, attemptId));
  });
}
