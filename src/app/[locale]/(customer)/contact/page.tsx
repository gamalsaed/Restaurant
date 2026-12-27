import type { Metadata } from "next";
import { Clock, MapPin, Phone, ReceiptText } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import {
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemMedia,
    ItemTitle,
} from "@/components/ui/item";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import { WhatsAppIcon } from "../_components/whatsapp-icon";
import { contact } from "../_services/contact.service";

const itemClass = "gap-3.5 bg-card p-4 md:p-5";
// shadcn puts the icon at the top, and here it should line up with the text
const iconClass = "size-11 self-center! translate-y-0! rounded-lg bg-cream text-primary";
const titleClass = "line-clamp-none text-base font-bold";
const outlineButton = cn(buttonVariants({ variant: "outline" }));
// On phones the buttons take their own full row, so they are easy to tap
const actionsClass = "basis-full sm:basis-auto [&>a]:flex-1";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("ContactPage");
    return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function ContactPage() {
    const t = await getTranslations("ContactPage");
    const tFooter = await getTranslations("Footer");
    const address = (await getLocale()) === "en" ? contact.addressEn : contact.addressAr;

    return (
        <div className="flex flex-col gap-3.5 px-4 py-6 md:px-7 md:py-10 xl:px-18">
            <h1 className="text-[28px] leading-10.25 font-bold md:text-[40px] md:leading-14.5">
                {t("title")}
            </h1>
            <p className="mb-2 text-[15px] leading-5.5 text-muted-foreground">
                {t("description")}
            </p>

            <Item variant="outline" className={itemClass}>
                <ItemMedia variant="icon" className={iconClass}>
                    <Phone aria-hidden="true" className="size-5" />
                </ItemMedia>
                <ItemContent>
                    <ItemTitle className={titleClass}>{t("phone")}</ItemTitle>
                    <ItemDescription>
                        <bdi dir="ltr">{contact.phoneNumber}</bdi>
                    </ItemDescription>
                </ItemContent>
                <ItemActions className={actionsClass}>
                    <a href={`tel:${contact.phoneNumber}`} className={cn(buttonVariants())}>
                        {t("call")}
                    </a>
                    {/* WhatsApp needs the country code, and 2 + 010... makes 2010... */}
                    <a
                        href={`https://wa.me/2${contact.phoneNumber}`}
                        target="_blank"
                        rel="noreferrer"
                        className={outlineButton}
                    >
                        <WhatsAppIcon />
                        {t("whatsapp")}
                    </a>
                </ItemActions>
            </Item>

            <Item variant="outline" className={itemClass}>
                <ItemMedia variant="icon" className={iconClass}>
                    <MapPin aria-hidden="true" className="size-5" />
                </ItemMedia>
                <ItemContent>
                    <ItemTitle className={titleClass}>{t("address")}</ItemTitle>
                    <ItemDescription className="line-clamp-none">{address}</ItemDescription>
                </ItemContent>
                <ItemActions className={actionsClass}>
                    <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                        target="_blank"
                        rel="noreferrer"
                        className={outlineButton}
                    >
                        {t("openMap")}
                    </a>
                </ItemActions>
            </Item>

            <Item variant="outline" className={itemClass}>
                <ItemMedia variant="icon" className={iconClass}>
                    <Clock aria-hidden="true" className="size-5" />
                </ItemMedia>
                <ItemContent>
                    <ItemTitle className={titleClass}>{t("hours")}</ItemTitle>
                    <ItemDescription>{tFooter("hours")}</ItemDescription>
                </ItemContent>
            </Item>

            <Item variant="outline" className={itemClass}>
                <ItemMedia variant="icon" className={iconClass}>
                    <ReceiptText aria-hidden="true" className="size-5" />
                </ItemMedia>
                <ItemContent>
                    <ItemTitle className={titleClass}>{t("orderHelp")}</ItemTitle>
                    <ItemDescription className="line-clamp-none">
                        {t("orderHelpText")}
                    </ItemDescription>
                </ItemContent>
                <ItemActions className={actionsClass}>
                    <Link
                        href="/account/orders"
                        className={outlineButton}
                    >
                        {t("myOrders")}
                    </Link>
                </ItemActions>
            </Item>
        </div>
    );
}
