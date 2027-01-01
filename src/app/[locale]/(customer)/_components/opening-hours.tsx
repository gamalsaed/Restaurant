import { useFormatter, useTranslations } from "next-intl";
import { clockToDate } from "@/shared/_utils/clock.utils";
import type { OpeningHoursProps } from "../_types/contact.types";

export function OpeningHours({ opening, closing }: OpeningHoursProps) {
    const t = useTranslations("Footer");
    const format = useFormatter();
    const toClock = (time: string) =>
        format.dateTime(clockToDate(time), { hour: "numeric", minute: "2-digit", timeZone: "UTC" });

    return t("hours", { opening: toClock(opening), closing: toClock(closing) });
}
