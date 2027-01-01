import { connection } from "next/server";
import { requireDriver } from "@/lib/api-auth";
import { privateResponse } from "@/lib/private-response";
import { getDriverOrders } from "@/shared/_services/driver-orders.service";

// Protected, drivers only
export async function GET() {
  await connection();
  return privateResponse(async () => {
    const { id } = await requireDriver();
    return Response.json(await getDriverOrders(id));
  });
}
