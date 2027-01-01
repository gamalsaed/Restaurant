import type { z } from "zod";
import type { HomeBanner, HomeHero, HomeImage, HomeTarget, LocalizedText } from "@/shared/_types/home-content.types";
import type { HeroDefaults, HomeErrors } from "../_types/home-form.types";

const emptyText: LocalizedText = { ar: "", en: "" };
export const emptyImage: HomeImage = { url: "", alt: emptyText };

// It starts with the texts customers see now
export function newHero({ ar, en }: HeroDefaults): HomeHero {
  return {
    eyebrow: { ar: ar.eyebrow, en: en.eyebrow },
    title: { ar: ar.title, en: en.title },
    description: { ar: ar.description, en: en.description },
    image: null,
    target: { type: "MENU" },
  };
}

// Off, so an unfinished one never shows by surprise
export const newBanner = (): HomeBanner => ({
  id: crypto.randomUUID(),
  isActive: false,
  title: emptyText,
  text: emptyText,
  image: emptyImage,
  target: { type: "MENU" },
});

// The server always writes the same order of fields, so the text is enough
export const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// The first problem of each field
export function getErrors(error?: z.ZodError): HomeErrors {
  const errors: HomeErrors = {};
  for (const { path, code } of error?.issues ?? []) {
    const problem = path.at(-1) === "url" ? "image" : code === "too_small" ? "required" : "invalid";
    errors[path.join(".")] ??= problem;
  }
  return errors;
}

// One text for each choice of the list
export const toTargetValue = (target: HomeTarget) =>
  target.type === "MENU" ? target.type : `${target.type}:${target.slug}`;

export function fromTargetValue(value: string): HomeTarget {
  const [type, slug] = value.split(":");
  return type === "CATEGORY" || type === "PRODUCT" ? { type, slug } : { type: "MENU" };
}
