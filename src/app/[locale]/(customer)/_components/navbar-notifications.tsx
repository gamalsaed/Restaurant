"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ItemGroup } from "@/components/ui/item";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Link, usePathname } from "@/i18n/navigation";
import { useNotifications } from "../_hooks/use-notifications";
import type { NotificationsProps } from "../_types/notification.types";
import { NotificationItem } from "./notification-item";
import { NotificationsError } from "./notifications-error";

const recentCount = 5;

export function NavbarNotifications({ userId }: NotificationsProps) {
    const t = useTranslations("Notifications");
    const pathname = usePathname();
    const queryClient = useQueryClient();
    const { data, error, isPending, refetch } = useNotifications(userId);
    // The navbar stays when the page changes, so opening an order has to close the popover
    const [open, setOpen] = useState(false);

    // For the same reason nothing else would load it again while the customer moves around
    useEffect(() => {
        queryClient.refetchQueries(
            { queryKey: ["notifications"], type: "active", stale: true },
            { cancelRefetch: false },
        );
    }, [pathname, queryClient]);

    const recent = data?.pages[0].notifications.slice(0, recentCount) ?? [];
    const unreadCount = data?.pages[0].unreadCount ?? 0;

    function changeOpen(isOpen: boolean) {
        setOpen(isOpen);
        if (isOpen) refetch({ cancelRefetch: false });
    }

    return (
        <Popover open={open} onOpenChange={changeOpen}>
            <PopoverTrigger
                render={<Button variant="ghost" className="min-w-11 px-0 text-primary lg:px-4" />}
            >
                <span className="relative">
                    <Bell aria-hidden="true" className="size-4.5" />
                    {unreadCount > 0 && (
                        <span
                            aria-hidden="true"
                            className="absolute -end-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-bold text-primary-foreground"
                        >
                            {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                    )}
                </span>
                <span className="max-lg:sr-only">{t("title")}</span>
                {unreadCount > 0 && (
                    <span className="sr-only">{t("unread", { count: String(unreadCount) })}</span>
                )}
            </PopoverTrigger>

            <PopoverContent
                align="end"
                className="max-h-(--available-height) w-90 max-w-(--available-width) overflow-y-auto p-3.5"
            >
                <PopoverTitle className="text-lg font-bold">{t("title")}</PopoverTitle>
                {isPending && <Skeleton className="h-48 w-full" />}
                {data && !error && recent.length === 0 && (
                    <p className="py-4 text-center text-muted-foreground">{t("emptyDescription")}</p>
                )}
                {recent.length > 0 && (
                    <ItemGroup className="gap-2">
                        {recent.map((notification) => (
                            <NotificationItem
                                key={notification.id}
                                notification={notification}
                                userId={userId}
                                onOpen={() => setOpen(false)}
                            />
                        ))}
                    </ItemGroup>
                )}
                {error && <NotificationsError error={error} onRetry={() => refetch()} />}
                <Link
                    href="/account/notifications"
                    onClick={() => setOpen(false)}
                    className={buttonVariants({ variant: "outline" })}
                >
                    {t("viewAll")}
                </Link>
            </PopoverContent>
        </Popover>
    );
}
