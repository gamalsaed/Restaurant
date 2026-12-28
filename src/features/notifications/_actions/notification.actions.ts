"use server";

import { requireCustomer } from "@/lib/api-auth";
import { ApiError } from "@/lib/api-error";
import { notificationIdSchema } from "@/shared/_schemas/notification.schema";
import { markNotificationRead } from "@/shared/_services/notification.service";
import { ServiceError } from "@/shared/_utils/service-error.utils";
import type { MarkReadResult } from "../_types/notification.types";

// Protected, customers only
export async function markAsRead(id: string): Promise<MarkReadResult> {
  try {
    const { id: customerId } = await requireCustomer();
    const notificationId = notificationIdSchema.safeParse(id);
    if (!notificationId.success) return { error: "invalid" };

    await markNotificationRead(customerId, notificationId.data);
  } catch (error) {
    if (error instanceof ApiError || error instanceof ServiceError) return { error: "failed" };
    throw error;
  }

  return { error: null };
}
