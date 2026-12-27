import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export function Hero() {
    const t = useTranslations("HomePage.hero");

    return (
        <section className="grid bg-primary-hover md:grid-cols-[4fr_5fr] xl:min-h-108.5">
            <div className="relative h-51.5 md:order-last md:h-auto">
                <Image
                    src="/images/hero.jpg"
                    alt={t("imageAlt")}
                    fill
                    preload
                    sizes="(min-width: 768px) 56vw, 100vw"
                    className="object-cover"
                />
            </div>

            <div className="flex flex-col items-start justify-center gap-2.5 px-5 py-6 text-cream md:gap-4 md:px-6 md:py-10.5 xl:px-14.5">
                <p className="text-xs leading-4.25 font-bold">{t("eyebrow")}</p>
                {/* pre-line keeps the line break written in the message */}
                <h1 className="text-[42px] leading-[1.45] font-bold whitespace-pre-line text-white md:text-[49px] xl:text-[72px]">
                    {t("title")}
                </h1>
                <p className="text-sm md:text-base md:leading-5.75">{t("description")}</p>
                <Link href="/menu" className={buttonVariants({ variant: "outline" })}>
                    {t("orderNow")}
                    <ArrowLeft aria-hidden="true" className="size-4.5 ltr:hidden" />
                </Link>
            </div>
        </section>
    );
}
