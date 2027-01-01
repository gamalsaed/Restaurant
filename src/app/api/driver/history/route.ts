import { connection, type NextRequest } from "next/server";
import { requireDriver } from "@/lib/api-auth";
import { privateResponse } from "@/lib/private-response";
import { driverHistoryQuerySchema } from "@/shared/_schemas/driver-orders.schema";
import { getDriverHistory } from "@/shared/_services/driver-orders.service";

// Protected, drivers only
export async function GET(request: NextRequest) {
  await connection();
  return privateResponse(async () => {
    const { id } = await requireDriver();
    const query = driverHistoryQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    return Response.json(await getDriverHistory(id, query));
  });
}
