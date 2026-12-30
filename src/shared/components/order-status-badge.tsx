import { useTranslations } from "next-intl";
import { ArrowUpRight, Check, CircleAlert, Clock, Contrast, Minus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";

// Same names as the OrderStatus enum in prisma/schema.prisma
const statuses = {
    PENDING: { variant: "warning", Icon: Clock },
    IN_PROGRESS: { variant: "progress", Icon: Contrast },
    OUT_FOR_DELIVERY: { variant: "info", Icon: ArrowUpRight },
    DELIVERED: { variant: "success", Icon: Check },
    FAILED_DELIVERY: { variant: "error", Icon: CircleAlert },
    REJECTED: { variant: "error", Icon: X },
    CANCELLED: { variant: "neutral", Icon: Minus },
} as const;

export function OrderStatusBadge({
    status,
    className,
}: {
    status: keyof typeof statuses;
    className?: string;
}) {
    const t = useTranslations("OrderStatus");
    const { variant, Icon } = statuses[status];

    return (
        <Badge variant={variant} className={className}>
            <Icon aria-hidden />
            {t(status)}
        </Badge>
    );
}
