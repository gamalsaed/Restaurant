import "server-only";

import { cacheLife } from "next/cache";
import prisma from "@/lib/prisma";

// From the admin's settings. A change there shows here within five minutes, the same as the menu.
// What isn't filled in stays null, and the pages leave it out
export async function getContact() {
    "use cache";
    cacheLife({ stale: 300, revalidate: 60, expire: 300 });

    const settings = await prisma.restaurantSettings.findUnique({
        where: { id: "restaurant" },
        select: { phoneNumber: true, addressAr: true, addressEn: true, openingTime: true, closingTime: true },
    });

    return {
        phoneNumber: settings?.phoneNumber || null,
        addressAr: settings?.addressAr || null,
        addressEn: settings?.addressEn || null,
        hours:
            settings?.openingTime && settings.closingTime
                ? { opening: settings.openingTime, closing: settings.closingTime }
                : null,
    };
}
