import { useTranslations } from "next-intl";
import { cn } from "cn";
import { BannerCard } from "@/shared/components/home/banner-card";
import type { HomeBannersProps } from "../_types/home.types";

export function HomeBanners({ banners }: HomeBannersProps) {
  const t = useTranslations("HomePage");

  return (
    <section aria-label={t("banners")}>
      <ul
        className={cn(
          "grid gap-3 md:gap-4",
          banners.length === 2 && "md:grid-cols-2",
          banners.length === 3 && "md:grid-cols-3",
        )}
      >
        {banners.map(({ id, ...banner }) => (
          <li key={id}>
            <BannerCard {...banner} />
          </li>
        ))}
      </ul>
    </section>
  );
}
