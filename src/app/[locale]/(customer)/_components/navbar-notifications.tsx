"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Item,
    ItemContent,
    ItemDescription,
    ItemGroup,
    ItemMedia,
    ItemTitle,
} from "@/components/ui/item";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Link } from "@/i18n/navigation";
import { notifications } from "../_services/notification.service";

export function NavbarNotifications() {
    const t = useTranslations("Notifications");
    // The navbar stays when the page changes, so opening an order has to close the popover
    const [open, setOpen] = useState(false);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                render={<Button variant="ghost" className="min-w-11 px-0 text-primary lg:px-4" />}
            >
                <Bell aria-hidden="true" className="size-4.5" />
                <span className="max-lg:sr-only">{t("title")}</span>
            </PopoverTrigger>

            <PopoverContent
                align="end"
                className="max-h-(--available-height) w-90 max-w-(--available-width) overflow-y-auto p-3.5"
            >
                <PopoverTitle className="text-lg font-bold">{t("title")}</PopoverTitle>
                <ItemGroup className="gap-2">
                    {notifications.map(({ id, type, orderNumber, readAt }) => (
                        <div key={id} role="listitem">
                            <Item
                                variant="outline"
                                size="sm"
                                className={cn(readAt ? "bg-background" : "bg-error-surface")}
                                render={
                                    <Link
                                        href={`/account/orders/${orderNumber}`}
                                        onClick={() => setOpen(false)}
                                    />
                                }
                            >
                                <ItemMedia variant="icon" className="text-primary">
                                    <Bell aria-hidden="true" className="size-4.5" />
                                </ItemMedia>
                                <ItemContent>
                                    <ItemTitle className="font-bold">{t(`types.${type}.title`)}</ItemTitle>
                                    <ItemDescription>
                                        {t.rich(`types.${type}.description`, {
                                            number: String(orderNumber),
                                            bdi: (chunks) => <bdi className="whitespace-nowrap">{chunks}</bdi>,
                                        })}
                                    </ItemDescription>
                                </ItemContent>
                                {!readAt && <Badge variant="error" className="self-start">{t("new")}</Badge>}
                            </Item>
                        </div>
                    ))}
                </ItemGroup>
                <p className="text-xs text-muted-foreground">{t("sampleData")}</p>
            </PopoverContent>
        </Popover>
    );
}
