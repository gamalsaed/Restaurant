import "server-only";

import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { CategoryChanges, CategoryData } from "../_schemas/admin-categories.schema";
import type { AdminCategory } from "../_types/admin-categories.types";
import { toSlug } from "../_utils/category-slug.utils";
import { ServiceError } from "../_utils/service-error.utils";

const categorySelect = {
  id: true,
  nameAr: true,
  nameEn: true,
  displayOrder: true,
  isActive: true,
  updatedAt: true,
} satisfies Prisma.CategorySelect;

// The customer menu uses it too, so both show the same order.
// Two added at the same moment can share a number, the rest keeps them from switching places
export const categoryOrder = [
  { displayOrder: "asc" },
  { createdAt: "asc" },
  { id: "asc" },
] satisfies Prisma.CategoryOrderByWithRelationInput[];

type CategoryRow = Prisma.CategoryGetPayload<{ select: typeof categorySelect }>;

const toAdminCategory = (category: CategoryRow): AdminCategory => ({
  ...category,
  updatedAt: category.updatedAt.toISOString(),
});

// Check requireAdmin before calling any of these

// Includes inactive categories
export async function getAdminCategories(): Promise<AdminCategory[]> {
  const categories = await prisma.category.findMany({
    orderBy: categoryOrder,
    select: categorySelect,
  });
  return categories.map(toAdminCategory);
}

const hasCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

// A new category goes last
export async function createCategory(data: CategoryData): Promise<AdminCategory> {
  const { _max } = await prisma.category.aggregate({ _max: { displayOrder: true } });
  const displayOrder = (_max.displayOrder ?? 0) + 1;
  const save = (slug: string) =>
    prisma.category.create({ data: { ...data, slug, displayOrder }, select: categorySelect });

  const slug = toSlug(data.nameEn ?? "");
  const uniqueSlug = `${slug || "category"}-${crypto.randomUUID().slice(0, 8)}`;
  if (!slug) return toAdminCategory(await save(uniqueSlug));

  // Try the clean one and let the database decide. Checking first would miss two saves at once
  const category = await save(slug).catch((error) => {
    if (hasCode(error, "P2002")) return save(uniqueSlug);
    throw error;
  });
  return toAdminCategory(category);
}

// The slug stays the same after a rename, so old links keep working
export async function updateCategory(
  id: string,
  { updatedAt, ...data }: CategoryChanges,
): Promise<AdminCategory> {
  try {
    // The date is checked in the same query, so two saves at once can't both pass
    const category = await prisma.category.update({
      where: { id, updatedAt },
      data,
      select: categorySelect,
    });
    return toAdminCategory(category);
  } catch (error) {
    // P2025 means no row matched: the category is gone, or it has a newer date
    if (!hasCode(error, "P2025")) throw error;
    const exists = await prisma.category.findUnique({ where: { id }, select: { id: true } });
    throw exists
      ? new ServiceError("conflict", "Category was changed by someone else")
      : new ServiceError("not-found", "Category not found");
  }
}

// Numbers the categories 1, 2, 3... in the order of the ids
export async function reorderCategories(ids: string[]): Promise<AdminCategory[]> {
  const saved = await prisma.category.findMany({ select: { id: true } });
  if (saved.length !== ids.length || !saved.every(({ id }) => ids.includes(id))) {
    throw new ServiceError("conflict", "The list of categories has changed");
  }
  // Raw, so it's one query and updatedAt stays: moving a category must not refuse an open edit of its name
  await prisma.$executeRaw`
    UPDATE "Category" SET "displayOrder" = sorted.place
    FROM unnest(${ids}::text[]) WITH ORDINALITY AS sorted(id, place)
    WHERE "Category".id = sorted.id`;
  return getAdminCategories();
}
