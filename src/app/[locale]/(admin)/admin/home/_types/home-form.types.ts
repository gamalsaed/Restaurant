import type { ReactNode } from "react";
import type {
  AdminHome,
  HomeBanner,
  HomeContent,
  HomeImage,
  HomeTarget,
  HomeTargets,
  LocalizedText,
} from "@/shared/_types/home-content.types";

type HeroCopy = { eyebrow: string; title: string; description: string; imageAlt: string; buttonText: string };
export type HeroDefaults = { ar: HeroCopy; en: HeroCopy };

// Pictures chosen but not saved, under "hero" or the id of a banner
export type HomePhotos = Record<string, Blob>;

// The path of a field, like "hero.title.ar", and the name of its message
export type HomeErrors = Record<string, "required" | "invalid" | "image">;

export type HomeViewProps = { userId: string; defaults: HeroDefaults };

export type HomeFormProps = HomeViewProps & {
  latest: AdminHome;
  // The latest copy couldn't be loaded, the last one is still shown
  hasRefreshError: boolean;
  onReload: () => Promise<AdminHome | undefined>;
};

export type HomeSave = { content: HomeContent; photos: HomePhotos; version: string | null };

export type HeroCardProps = {
  hero: HomeContent["hero"];
  photo?: Blob;
  defaults: HeroDefaults;
  targets: HomeTargets;
  errors: HomeErrors;
  onChange: (hero: HomeContent["hero"], photo?: Blob) => void;
};

export type BannersCardProps = {
  banners: HomeBanner[];
  photos: HomePhotos;
  targets: HomeTargets;
  errors: HomeErrors;
  onChange: (banner: HomeBanner, photo?: Blob) => void;
  // Adding, removing and moving
  onListChange: (banners: HomeBanner[]) => void;
};

export type BannerFieldsProps = Pick<BannersCardProps, "targets" | "errors" | "onChange"> & {
  banner: HomeBanner;
  photo?: Blob;
  index: number;
  onRemove: () => void;
};

export type SectionsCardProps = {
  sections: HomeContent["sections"];
  onChange: (sections: HomeContent["sections"]) => void;
};

export type LocalizedFieldProps = {
  path: string;
  label: string;
  value: LocalizedText;
  maxLength: number;
  // More than one line, for the title that can break
  isMultiline?: boolean;
  hint?: string;
  errors: HomeErrors;
  onChange: (value: LocalizedText) => void;
};

export type ImageFieldProps = {
  path: string;
  image: HomeImage | null;
  photo?: Blob;
  hint?: ReactNode;
  errors: HomeErrors;
  onChange: (image: HomeImage | null, photo?: Blob) => void;
};

export type TargetSelectProps = {
  label: string;
  target: HomeTarget;
  targets: HomeTargets;
  // What happens on the page when customers can't open it
  missingHint: string;
  onChange: (target: HomeTarget) => void;
};

export type HomePreviewProps = {
  content: HomeContent;
  photos: HomePhotos;
  defaults: HeroDefaults;
  targets: HomeTargets;
};
