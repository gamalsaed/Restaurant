import { z } from "zod";
import { recordIdSchema } from "@/features/admin-orders/_schemas/admin-order-details.schema";

// Order.id, not the number people see
export const customerOrderParamsSchema = z.object({ orderId: recordIdSchema });
