import { MapPin, Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import { contact } from "../_services/contact.service";
import { WhatsAppIcon } from "./whatsapp-icon";

const linkClass = cn(buttonVariants({ variant: "outline" }), "min-w-0");
const iconClass = cn(buttonVariants({ variant: "outline", size: "icon" }));

export function Footer() {
    const t = useTranslations("Footer");
    const tNavbar = useTranslations("Navbar");
    const address = useLocale() === "en" ? contact.addressEn : contact.addressAr;

    return (
        <footer className="flex flex-col gap-2 bg-sidebar px-4 py-5.5 text-cream md:px-14 md:py-8">
            <p className="text-[22px] leading-8 font-bold text-white md:text-[27px] md:leading-9.75">
                {tNavbar("brand")}
            </p>
            <p className="text-sm">{t("tagline")}</p>
            <p className="text-sm">{t("hours")}</p>
            <nav aria-label={t("label")} className="flex flex-wrap gap-2 py-1">
                {/* On phones the icons get their own row, so the links stay together */}
                <div className="flex w-full gap-2 sm:w-auto">
                    <Link
                        href={`tel:${contact.phoneNumber}`}
                        aria-label={t("call")}
                        title={t("call")}
                        className={iconClass}
                    >
                        <Phone aria-hidden="true" className="size-5" />
                    </Link>
                    {/* WhatsApp needs the country code, and 2 + 010... makes 2010... */}
                    <Link
                        href={`https://wa.me/2${contact.phoneNumber}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t("whatsapp")}
                        title={t("whatsapp")}
                        className={iconClass}
                    >
                        <WhatsAppIcon />
                    </Link>
                    <Link
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t("openMap")}
                        title={t("openMap")}
                        className={iconClass}
                    >
                        <MapPin aria-hidden="true" className="size-5" />
                    </Link>
                </div>
                <Link href="/contact" className={linkClass}>
                    {t("contact")}
                </Link>
                <Link href="/menu" className={linkClass}>
                    {tNavbar("menu")}
                </Link>
            </nav>
            <p className="text-[13px] leading-4.75 text-cream/90">{t("sampleData")}</p>
        </footer>
    );
}
