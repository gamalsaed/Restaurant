import Image from "next/image";
import { useTranslations } from "next-intl";

export function SignInHero() {
    const t = useTranslations("Auth.signIn");
    const tNavbar = useTranslations("Navbar");

    // Lazy loading (the default) keeps phones from downloading the photo while it's hidden
    return (
        <div className="hidden overflow-hidden rounded-xl border bg-primary-hover lg:block">
            <Image
                src="/images/auth/hero.svg"
                alt=""
                width={518}
                height={310}
                className="h-auto w-full"
            />
            <div className="flex flex-col gap-2 p-6">
                <p className="text-[27px] leading-9.75 font-bold text-white">
                    {tNavbar("brand")}
                </p>
                <p className="text-base text-cream">{t("heroTagline")}</p>
            </div>
        </div>
    );
}
