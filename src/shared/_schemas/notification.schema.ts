import { z } from "zod";

export const notificationIdSchema = z.string().min(1);

// The last notification the client already has. Missing for the first page
export const notificationCursorSchema = notificationIdSchema.nullable();
