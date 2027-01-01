import { MapPin, Phone } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import { getContact } from "../_services/contact.service";
import { getMapUrl, getWhatsAppUrl } from "../_utils/contact.utils";
import { OpeningHours } from "./opening-hours";
import { WhatsAppIcon } from "./whatsapp-icon";

const colors = "border-cream/40 bg-transparent text-cream hover:bg-cream hover:text-foreground";
const linkClass = cn(buttonVariants({ variant: "outline" }), "min-w-0", colors);
const iconClass = cn(buttonVariants({ variant: "outline", size: "icon" }), colors);

export async function Footer() {
    const t = await getTranslations("Footer");
    const tNavbar = await getTranslations("Navbar");
    const { phoneNumber, addressAr, addressEn, hours } = await getContact();
    const address = ((await getLocale()) === "en" && addressEn) || addressAr;
    const whatsAppUrl = phoneNumber && getWhatsAppUrl(phoneNumber);

    return (
        <footer className="flex flex-col gap-2 bg-sidebar px-4 pt-7 text-cream md:px-7 md:pt-10 xl:px-14">
            <p className="text-[26px] leading-9 font-black text-white md:text-[32px] md:leading-11">
                {tNavbar("brand")}
            </p>
            <p className="text-sm">{t("tagline")}</p>
            {hours && (
                <p className="text-sm">
                    <OpeningHours {...hours} />
                </p>
            )}
            <nav aria-label={t("label")} className="flex flex-wrap gap-2 py-1">
                {/* On phones the icons get their own row, so the links stay together */}
                {(phoneNumber || address) && (
                    <div className="flex w-full gap-2 sm:w-auto">
                        {phoneNumber && (
                            <Link
                                href={`tel:${phoneNumber}`}
                                aria-label={t("call")}
                                title={t("call")}
                                className={iconClass}
                            >
                                <Phone aria-hidden="true" className="size-5" />
                            </Link>
                        )}
                        {whatsAppUrl && (
                            <Link
                                href={whatsAppUrl}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={t("whatsapp")}
                                title={t("whatsapp")}
                                className={iconClass}
                            >
                                <WhatsAppIcon />
                            </Link>
                        )}
                        {address && (
                            <Link
                                href={getMapUrl(address)}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={t("openMap")}
                                title={t("openMap")}
                                className={iconClass}
                            >
                                <MapPin aria-hidden="true" className="size-5" />
                            </Link>
                        )}
                    </div>
                )}
                <Link href="/contact" className={linkClass}>
                    {t("contact")}
                </Link>
                <Link href="/menu" className={linkClass}>
                    {tNavbar("menu")}
                </Link>
            </nav>
            {/* Out to the edges of the footer */}
            <div
                aria-hidden="true"
                className="-mx-4 mt-5 h-4 bg-[repeating-conic-gradient(var(--primary)_0_25%,var(--card)_0_50%)] bg-size-[16px_16px] md:-mx-7 xl:-mx-14"
            />
        </footer>
    );
}
