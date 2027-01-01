import { z } from "zod";
import { accountVersionSchema } from "@/features/admin-customers/_schemas/admin-customers.schema";
import { isProductImage } from "../_utils/product-image.utils";

// The sections under the hero. The hero itself is always first
export const homeSections = ["banners", "combos", "discounts", "categories", "featured"] as const;

export const maxBanners = 3;

export const maxHomeText = { eyebrow: 80, title: 60, description: 200, alt: 150, bannerTitle: 60, bannerText: 120 };

// PostgreSQL can't save some control characters, or half of an emoji.
// It's plain text, React writes any tags in it as text too
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => value.isWellFormed() && !/\p{Cc}/u.test(value));

// The big title may break once
const title = z
  .string()
  .trim()
  .min(1)
  .max(maxHomeText.title)
  .refine((value) => value.isWellFormed() && !/(?!\n)\p{Cc}|\n[^]*\n/u.test(value));

// Both always, so no customer gets half a page in the other language
const both = (text: z.ZodString) => z.strictObject({ ar: text, en: text });

const slug = z.string().max(100).regex(/^[\w-]+$/);

// Only places inside the menu, never an address. Slugs don't change after they are made
const target = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("MENU") }),
  z.strictObject({ type: z.literal("CATEGORY"), slug }),
  z.strictObject({ type: z.literal("PRODUCT"), slug }),
]);

const image = z.strictObject({ url: z.string().max(500), alt: both(line(maxHomeText.alt)) });

// Also used to read what is saved. A picture whose address isn't allowed any more must not hide
// the rest of the page, so only a save checks the addresses
export const homeContentSchema = z.strictObject({
  // Null shows the built-in one
  hero: z
    .strictObject({
      eyebrow: both(line(maxHomeText.eyebrow)),
      title: both(title),
      description: both(line(maxHomeText.description)),
      // Null keeps the built-in picture
      image: image.nullable(),
      target,
    })
    .nullable(),
  banners: z
    .array(
      z.strictObject({
        id: z.uuid(),
        isActive: z.boolean(),
        title: both(line(maxHomeText.bannerTitle)),
        text: both(line(maxHomeText.bannerText)),
        image,
        target,
      }),
    )
    .max(maxBanners)
    .refine((banners) => new Set(banners.map(({ id }) => id)).size === banners.length),
  // In the order customers see them
  sections: z
    .array(z.strictObject({ name: z.enum(homeSections), isVisible: z.boolean() }))
    .length(homeSections.length)
    .refine((sections) => new Set(sections.map(({ name }) => name)).size === sections.length),
});

export const newHomeContentSchema = homeContentSchema.superRefine(({ hero, banners }, context) => {
  const check = (url: string | undefined, path: (string | number)[]) => {
    if (url !== undefined && !isProductImage(url)) {
      context.addIssue({ code: "custom", path: [...path, "image", "url"], message: "Not one of our pictures" });
    }
  };
  check(hero?.image?.url, ["hero"]);
  banners.forEach((banner, index) => check(banner.image.url, ["banners", index]));
});

export const updateHomeSchema = z.strictObject({
  content: newHomeContentSchema,
  // The page as the staff member saw it, so newer changes aren't replaced. Null when nothing was saved yet
  expected: z.strictObject({ version: accountVersionSchema.nullable() }),
});
