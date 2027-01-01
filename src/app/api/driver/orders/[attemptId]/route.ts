import { connection } from "next/server";
import { requireDriver } from "@/lib/api-auth";
import { privateResponse } from "@/lib/private-response";
import { driverOrderParamsSchema } from "@/shared/_schemas/driver-orders.schema";
import { getDriverOrder } from "@/shared/_services/driver-orders.service";

// Protected, drivers only
export function GET(_request: Request, { params }: RouteContext<"/api/driver/orders/[attemptId]">) {
  return privateResponse(async () => {
    await connection();
    const { id } = await requireDriver();
    const { attemptId } = driverOrderParamsSchema.parse(await params);
    return Response.json(await getDriverOrder(id, attemptId));
  });
}
