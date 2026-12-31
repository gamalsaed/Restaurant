import { connection } from "next/server";
import { requireDriver } from "@/lib/api-auth";
import { privateResponse } from "@/lib/private-response";
import { getDriverAccount } from "@/shared/_services/driver-orders.service";

// Protected, drivers only
export function GET() {
  return privateResponse(async () => {
    await connection();
    const { id } = await requireDriver();
    return Response.json(await getDriverAccount(id));
  });
}
