import { driverAvailabilitySchema } from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import { updateDriverAvailability } from "@/features/admin-drivers/_services/admin-drivers.service";
import { requireDriverMutation } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { privateResponse } from "@/lib/private-response";

// Protected, drivers only. Always the driver's own switch
export function PATCH(request: Request) {
  return privateResponse(async () => {
    const { id } = await requireDriverMutation();
    const data = driverAvailabilitySchema.parse(await readJsonBody(request));
    return Response.json(await updateDriverAvailability(null, id, data));
  });
}
