"use server";

import { requireCustomer } from "@/lib/api-auth";
import { ApiError } from "@/lib/api-error";
import { customerOrderParamsSchema } from "@/shared/_schemas/customer-order.schema";
import { getReorder } from "@/shared/_services/reorder.service";
import { CheckoutError, ServiceError } from "@/shared/_utils/service-error.utils";
import type { ReorderResult } from "../_types/reorder.types";

// Protected, customers only. It saves nothing, the cart lives in the browser
export async function reorder(orderId: string): Promise<ReorderResult> {
  try {
    const { id: customerId } = await requireCustomer();
    const params = customerOrderParamsSchema.safeParse({ orderId });
    if (!params.success) return { error: "failed" };

    return { error: null, ...(await getReorder(customerId, params.data.orderId)) };
  } catch (error) {
    // The menu can't take orders yet
    if (error instanceof CheckoutError) return { error: "unavailable" };
    if (error instanceof ApiError || error instanceof ServiceError) return { error: "failed" };
    throw error;
  }
}
