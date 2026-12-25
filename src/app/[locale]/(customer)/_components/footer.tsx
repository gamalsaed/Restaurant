import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";

const linkClass = cn(buttonVariants({ variant: "outline" }), "min-w-0");

export function Footer() {
    const t = useTranslations("Footer");
    const tNavbar = useTranslations("Navbar");

    return (
        <footer className="flex flex-col gap-2 bg-sidebar px-4 py-5.5 text-cream md:px-14 md:py-8">
            <p className="text-[22px] leading-8 font-bold text-white md:text-[27px] md:leading-9.75">
                {tNavbar("brand")}
            </p>
            <p className="text-sm">{t("tagline")}</p>
            <p className="text-[13px] leading-4.75 text-cream/90">{t("pendingInfo")}</p>
            <nav aria-label={t("label")} className="flex flex-wrap gap-2">
                <Link href="/contact" className={linkClass}>
                    {t("contact")}
                </Link>
                <Link href="/menu" className={linkClass}>
                    {tNavbar("menu")}
                </Link>
            </nav>
        </footer>
    );
}
