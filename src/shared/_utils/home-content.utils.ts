import { homeContentSchema, homeSections } from "../_schemas/home-content.schema";
import type { HomeContent, HomeTarget } from "../_types/home-content.types";

// The page as it is before anyone edits it
export const defaultHomeContent: HomeContent = {
  hero: null,
  banners: [],
  sections: homeSections.map((name) => ({ name, isVisible: true })),
};

// Nothing saved, or something the page can't use, shows the default page
export const readHomeContent = (saved: unknown): HomeContent =>
  homeContentSchema.safeParse(saved).data ?? defaultHomeContent;

// Undefined when customers can't open it now: hidden, sold out, archived or in a category that is off
export function getTargetHref(
  target: HomeTarget,
  { products, categories }: { products: { slug: string }[]; categories: { slug: string }[] },
) {
  if (target.type === "MENU") return "/menu";
  const isTarget = ({ slug }: { slug: string }) => slug === target.slug;
  if (target.type === "CATEGORY") return categories.some(isTarget) ? `/menu?category=${target.slug}` : undefined;
  return products.some(isTarget) ? `/products/${target.slug}` : undefined;
}
