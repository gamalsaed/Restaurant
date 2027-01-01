import type { z } from "zod";
import type { homeContentSchema, homeSections, updateHomeSchema } from "../_schemas/home-content.schema";

export type HomeSectionName = (typeof homeSections)[number];
export type HomeContent = z.output<typeof homeContentSchema>;
export type HomeHero = NonNullable<HomeContent["hero"]>;
export type HomeBanner = HomeContent["banners"][number];
export type HomeTarget = HomeBanner["target"];
export type HomeImage = HomeBanner["image"];
export type LocalizedText = { ar: string; en: string };
export type HomeUpdate = z.output<typeof updateHomeSchema>;

type MenuTarget = { slug: string; nameAr: string; nameEn: string | null };
// What customers can open now
export type HomeTargets = { categories: MenuTarget[]; products: MenuTarget[] };

export type AdminHome = {
  content: HomeContent;
  // Goes back with a save. Null when nothing was saved yet
  version: string | null;
  targets: HomeTargets;
};
export type AdminHomeResponse = { success: true; data: AdminHome };

// ---------- What the components show, already in one language ----------

type ShownImage = { url: string; alt: string };

export type HomeImageProps = {
  image?: ShownImage;
  // Instead of a missing or broken picture. Without one a plain box is shown
  fallback?: ShownImage;
  sizes: string;
  preload?: boolean;
};

export type HeroProps = {
  eyebrow: string;
  title: string;
  description: string;
  buttonText: string;
  image?: ShownImage;
  fallback: ShownImage;
  href: string;
};

export type BannerCardProps = { title: string; text: string; image?: ShownImage; href: string };
