"use client";

import { useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ItemGroup } from "@/components/ui/item";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Link, usePathname } from "@/i18n/navigation";
import { useNotificationSound } from "../_hooks/use-notification-sound";
import { useNotifications } from "../_hooks/use-notifications";
import type { NotificationsPopoverProps } from "../_types/notification.types";
import { NotificationItem } from "./notification-item";
import { NotificationSoundToggle } from "./notification-sound-toggle";
import { NotificationsError } from "./notifications-error";

const recentCount = 5;
const pollInterval = 10 * 1000;

const triggerStyles = {
    customer: {
        button: "ghost",
        className: "min-w-11 px-0 text-primary lg:px-4",
        icon: "size-4.5",
        label: "max-lg:sr-only",
    },
    admin: {
        button: "outline",
        className: "h-9 min-w-9 px-0 text-xs md:min-w-0 md:px-3",
        icon: "size-3.5",
        label: "max-md:sr-only",
    },
} as const;

export function NotificationsPopover({
    userId,
    audience,
    variant = "customer",
    viewAllHref,
    ordersHref,
    className,
}: NotificationsPopoverProps) {
    const t = useTranslations("Notifications");
    const pathname = usePathname();
    const queryClient = useQueryClient();
    const { data, error, isPending, isEnabled, refetch } = useNotifications(
        audience,
        userId,
        pollInterval,
    );
    useNotificationSound(audience, userId, data?.pages[0].notifications);
    // The header stays when the page changes, so opening an order has to close the popover
    const [open, setOpen] = useState(false);

    // For the same reason nothing else would load it again while the user moves around
    useEffect(() => {
        queryClient.refetchQueries(
            { queryKey: ["notifications"], type: "active", stale: true },
            { cancelRefetch: false },
        );
    }, [pathname, queryClient]);

    const recent = data?.pages[0].notifications.slice(0, recentCount) ?? [];
    const unreadCount = data?.pages[0].unreadCount ?? 0;
    const styles = triggerStyles[variant];

    function changeOpen(isOpen: boolean) {
        setOpen(isOpen);
        if (isOpen && isEnabled) refetch({ cancelRefetch: false });
    }

    return (
        <Popover open={open} onOpenChange={changeOpen}>
            <PopoverTrigger
                render={<Button variant={styles.button} className={cn(styles.className, className)} />}
            >
                <span className="relative" aria-live="polite">
                    <Bell aria-hidden="true" className={styles.icon} />
                    {unreadCount > 0 && (
                        <span
                            aria-hidden="true"
                            className="absolute -end-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-bold text-primary-foreground"
                        >
                            {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                    )}
                    {unreadCount > 0 && (
                        <span className="sr-only">{t("unread", { count: String(unreadCount) })}</span>
                    )}
                </span>
                <span className={styles.label}>{t("title")}</span>
            </PopoverTrigger>

            <PopoverContent
                align="end"
                className={cn(
                    "max-h-(--available-height) w-90 max-w-(--available-width) overflow-y-auto p-3.5",
                    variant === "customer" && "customer-theme",
                )}
            >
                <div className="flex items-center justify-between">
                    <PopoverTitle className="text-lg font-bold">{t("title")}</PopoverTitle>
                    <NotificationSoundToggle userId={userId} />
                </div>
                {!isEnabled && (
                    <p className="py-4 text-center text-muted-foreground">{t("unavailable")}</p>
                )}
                {isEnabled && isPending && <Skeleton className="h-48 w-full" />}
                {data && !error && recent.length === 0 && (
                    <p className="py-4 text-center text-muted-foreground">{t(audience === "admin" ? "adminEmpty" : "emptyDescription")}</p>
                )}
                {recent.length > 0 && (
                    <ItemGroup className="gap-2">
                        {recent.map((notification) => (
                            <NotificationItem
                                key={notification.id}
                                notification={notification}
                                userId={userId}
                                ordersHref={ordersHref}
                                onOpen={() => setOpen(false)}
                            />
                        ))}
                    </ItemGroup>
                )}
                {error && <NotificationsError error={error} onRetry={() => refetch()} />}
                <Link
                    href={viewAllHref}
                    onClick={() => setOpen(false)}
                    className={buttonVariants({ variant: "outline" })}
                >
                    {t("viewAll")}
                </Link>
            </PopoverContent>
        </Popover>
    );
}
