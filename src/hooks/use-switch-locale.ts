import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";

export function useSwitchLocale() {
  const nextLocale = useLocale() === "ar" ? "en" : "ar";
  const pathname = usePathname();
  const router = useRouter();

  // usePathname has no query, so add it back or links like reset password lose their token
  const switchLocale = () =>
    router.replace(`${pathname}${window.location.search}`, {
      locale: nextLocale,
    });

  return { nextLocale, switchLocale };
}
