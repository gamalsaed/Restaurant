import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { HomeBanner, HomeImage } from "@/shared/_types/home-content.types";
import { getTargetHref } from "@/shared/_utils/home-content.utils";
import { isProductImage } from "@/shared/_utils/product-image.utils";
import { BannerCard } from "@/shared/components/home/banner-card";
import { Hero } from "@/shared/components/home/hero";
import { usePhotoUrl } from "../../menu/_hooks/use-photo-url";
import type { HomePreviewProps } from "../_types/home-form.types";
import { newHero } from "../_utils/home-form.utils";

type Locale = "ar" | "en";

const toShown = (image: HomeImage | null, locale: Locale, photoUrl?: string) => {
  const url = photoUrl ?? image?.url;
  if (!image || !url || (!photoUrl && !isProductImage(url))) return undefined;
  return { url, alt: image.alt[locale] };
};

// The hero and the banners as they would look after a save. The other sections come from the menu
export function HomePreview(props: HomePreviewProps) {
  const t = useTranslations("Admin.Home.Preview");

  return (
    <Card className="gap-4 p-4 md:p-6">
      <div>
        <h2 className="text-xl leading-8 font-bold">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      <Tabs defaultValue="ar" className="gap-4">
        <TabsList aria-label={t("language")}>
          <TabsTrigger value="ar">{t("ar")}</TabsTrigger>
          <TabsTrigger value="en">{t("en")}</TabsTrigger>
        </TabsList>
        <TabsContent value="ar">
          <Preview {...props} locale="ar" />
        </TabsContent>
        <TabsContent value="en">
          <Preview {...props} locale="en" />
        </TabsContent>
      </Tabs>
    </Card>
  );
}

function Preview({ content, photos, defaults, targets, locale }: HomePreviewProps & { locale: Locale }) {
  const hero = content.hero ?? newHero(defaults);
  const heroPhotoUrl = usePhotoUrl(photos.hero);
  const { imageAlt, buttonText } = defaults[locale];
  const isShown = content.sections.some(({ name, isVisible }) => name === "banners" && isVisible);
  const banners = isShown
    ? content.banners.filter(({ isActive, target }) => isActive && getTargetHref(target, targets))
    : [];

  return (
    // Only to look at, its links must not leave the form
    <div inert lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="customer-theme overflow-hidden rounded-lg border bg-background">
      <Hero
        eyebrow={hero.eyebrow[locale]}
        title={hero.title[locale]}
        description={hero.description[locale]}
        buttonText={buttonText}
        image={toShown(hero.image, locale, heroPhotoUrl)}
        fallback={{ url: "/images/hero.jpg", alt: imageAlt }}
        href="/menu"
      />
      {banners.length > 0 && (
        <ul className="grid gap-3 p-4 md:grid-cols-2 md:gap-4">
          {banners.map((banner) => (
            <li key={banner.id}>
              <PreviewBanner banner={banner} photo={photos[banner.id]} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PreviewBanner({ banner, photo, locale }: { banner: HomeBanner; photo?: Blob; locale: Locale }) {
  const photoUrl = usePhotoUrl(photo);
  return (
    <BannerCard
      title={banner.title[locale]}
      text={banner.text[locale]}
      image={toShown(banner.image, locale, photoUrl)}
      href="/menu"
    />
  );
}
