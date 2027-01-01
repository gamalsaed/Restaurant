import { connection } from "next/server";
import { requireDriver } from "@/lib/api-auth";
import { privateResponse } from "@/lib/private-response";
import { driverOrderParamsSchema } from "@/shared/_schemas/driver-orders.schema";
import { getDriverOrder } from "@/shared/_services/driver-orders.service";

// Protected, drivers only
export async function GET(_request: Request, { params }: RouteContext<"/api/driver/orders/[attemptId]">) {
  await connection();
  return privateResponse(async () => {
    const { id } = await requireDriver();
    const { attemptId } = driverOrderParamsSchema.parse(await params);
    return Response.json(await getDriverOrder(id, attemptId));
  });
}
