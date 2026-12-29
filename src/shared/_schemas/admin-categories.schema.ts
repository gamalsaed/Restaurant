import { z } from "zod";

// The form passes its translated messages, the rules stay the same for the API
type CategoryMessages = {
  nameArRequired?: string;
  tooLong?: (max: number) => string;
  invalidText?: string;
};

export function buildCategorySchema(messages: CategoryMessages = {}) {
  const name = z
    .string()
    .trim()
    .max(100, messages.tooLong?.(100))
    // No line breaks or hidden control characters. PostgreSQL can't even save some of them
    .regex(/^\P{Cc}*$/u, messages.invalidText);

  // Unknown keys like slug or displayOrder are dropped
  return z.object({
    nameAr: name.min(1, messages.nameArRequired),
    // An empty name is saved as null
    nameEn: name.transform((value) => value || null).nullish(),
  });
}

export const categorySchema = buildCategorySchema();

export const categoryChangesSchema = categorySchema.extend({
  // From the copy the admin opened, so an old copy can't replace newer changes
  updatedAt: z.iso
    .datetime()
    .transform((value) => new Date(value))
    // PostgreSQL can't read the year 0
    .refine((date) => date.getTime() > 0),
});

export const categoryIdSchema = z.string().trim().min(1).max(100).regex(/^\P{Cc}*$/u);

// Every category, from the first to the last
export const categoriesOrderSchema = z.object({ ids: z.array(categoryIdSchema).min(1).max(1000) });

export type CategoryInput = z.input<typeof categorySchema>;
export type CategoryData = z.output<typeof categorySchema>;
export type CategoryChanges = z.output<typeof categoryChangesSchema>;
