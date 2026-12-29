import { z } from "zod";

// Any simple id is fine, not only the ones Prisma makes
export const recordIdSchema = z.string().max(100).regex(/^[\w-]+$/);

// Order.id, not the number people see
export const adminOrderParamsSchema = z.object({ orderId: recordIdSchema });
