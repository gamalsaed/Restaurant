import { connection, type NextRequest } from "next/server";
import { requireCustomer } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";
import {
    notificationCursorSchema,
    notificationIdSchema,
} from "@/shared/_schemas/notification.schema";
import {
    getCustomerNotifications,
    markNotificationRead,
} from "@/shared/_services/notification.service";

// Protected, customers only

export async function GET(request: NextRequest) {
    await connection();
    try {
        const { id: customerId } = await requireCustomer();
        const cursor = notificationCursorSchema.parse(request.nextUrl.searchParams.get("cursor"));

        return Response.json(await getCustomerNotifications(customerId, cursor));
    } catch (error) {
        return handleApiError(error);
    }
}

// Only marks it as read, so there is no body
export async function PATCH(request: NextRequest) {
    try {
        const { id: customerId } = await requireCustomer();
        const id = notificationIdSchema.parse(request.nextUrl.searchParams.get("id"));

        await markNotificationRead(customerId, id);
        return Response.json({ id });
    } catch (error) {
        return handleApiError(error);
    }
}
