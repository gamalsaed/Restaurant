import "server-only";

import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { CategoriesOrder, CategoryChanges, CategoryData, CategoryStatus } from "../_schemas/admin-categories.schema";
import type { AuditActor } from "../_types/admin-activity.types";
import type { AdminCategory } from "../_types/admin-categories.types";
import { toSlug } from "../_utils/category-slug.utils";
import { combosSlug } from "../_utils/combo.utils";
import { ConflictError, ServiceError } from "../_utils/service-error.utils";
import { getChanges, saveAuditEvent } from "./audit.service";
import { syncCategoryCombos } from "./combo-stop.service";
import { lockProducts } from "./product-order.service";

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

const getAuditValues = ({ nameAr, nameEn, isActive }: CategoryRow) => ({ name: nameAr, nameEn, isActive });

// Check requireAdmin before calling any of these

// Includes inactive categories
export async function getAdminCategories(
  db: Prisma.TransactionClient = prisma,
): Promise<AdminCategory[]> {
  const categories = await db.category.findMany({
    orderBy: categoryOrder,
    select: categorySelect,
  });
  return categories.map(toAdminCategory);
}

// The category combos go in. Null when the menu doesn't have it
export async function getCombosCategory(): Promise<AdminCategory | null> {
  const category = await prisma.category.findUnique({ where: { slug: combosSlug }, select: categorySelect });
  return category && toAdminCategory(category);
}

const hasCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

// A new category goes last
export async function createCategory(actor: AuditActor, data: CategoryData): Promise<AdminCategory> {
  const { _max } = await prisma.category.aggregate({ _max: { displayOrder: true } });
  const displayOrder = (_max.displayOrder ?? 0) + 1;
  const save = (slug: string) =>
    prisma.$transaction(async (tx) => {
      const category = await tx.category.create({ data: { ...data, slug, displayOrder }, select: categorySelect });
      await saveAuditEvent(tx, actor, {
        action: "CREATED",
        entity: "CATEGORY",
        id: category.id,
        name: category.nameAr,
        changes: getChanges(null, getAuditValues(category)),
      });
      return category;
    });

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

async function saveChanges(
  db: Prisma.TransactionClient,
  actor: AuditActor,
  id: string,
  { updatedAt, ...data }: CategoryChanges | CategoryStatus,
): Promise<AdminCategory> {
  const saved = await db.category.findUnique({ where: { id }, select: categorySelect });
  if (!saved) throw new ServiceError("not-found", "Category not found");
  try {
    // The date is checked in the same query, so two saves at once can't both pass.
    // It also means "saved" is really what was there before
    const category = await db.category.update({
      where: { id, updatedAt },
      data,
      select: categorySelect,
    });
    await saveAuditEvent(db, actor, {
      action: "UPDATED",
      entity: "CATEGORY",
      id,
      name: category.nameAr,
      changes: getChanges(getAuditValues(saved), getAuditValues(category)),
    });
    return toAdminCategory(category);
  } catch (error) {
    // P2025 means no row matched: the category is gone, or it has a newer date
    if (!hasCode(error, "P2025")) throw error;
    const exists = await db.category.findUnique({ where: { id }, select: { id: true } });
    throw exists
      ? new ConflictError("CATEGORY_CHANGED", "Category was changed by someone else")
      : new ServiceError("not-found", "Category not found");
  }
}

// The slug stays the same after a rename, so old links keep working
export const updateCategory = (actor: AuditActor, id: string, changes: CategoryChanges) =>
  prisma.$transaction((tx) => saveChanges(tx, actor, id, changes));

// Shows or hides the category with everything in it. The products keep their own switches.
// Combos that have something from it stop with it, and wait for an admin when it is back
export async function setCategoryStatus(
  actor: AuditActor,
  id: string,
  status: CategoryStatus,
): Promise<AdminCategory> {
  return prisma.$transaction(
    async (tx) => {
      // Before the category, in the same order as saving a product, so the two can't wait for each other
      await lockProducts(tx);
      const category = await tx.category.findUnique({ where: { id }, select: categorySelect });
      // Already so: the same request again after its answer was lost, or another admin was faster
      if (category?.isActive === status.isActive) return toAdminCategory(category);

      await syncCategoryCombos(tx, id);
      const saved = await saveChanges(tx, actor, id, status);
      await syncCategoryCombos(tx, id);
      return saved;
    },
    { timeout: 15_000 },
  );
}

// Numbers the categories 1, 2, 3... in the order of the ids, if the saved order is still expectedIds
export async function reorderCategories(
  actor: AuditActor,
  { ids, expectedIds }: CategoriesOrder,
): Promise<AdminCategory[]> {
  return prisma.$transaction(async (tx) => {
    // Other moves, edits and new categories wait here until this one is saved, reading doesn't.
    // Locking only the rows would let a new category in after the check
    await tx.$executeRaw`LOCK TABLE "Category" IN SHARE ROW EXCLUSIVE MODE`;

    const saved = await tx.category.findMany({ orderBy: categoryOrder, select: { id: true } });
    if (saved.length !== expectedIds.length || saved.some(({ id }, index) => id !== expectedIds[index])) {
      throw new ConflictError("CATEGORY_ORDER_CHANGED", "The order of the categories has changed");
    }

    // Raw, so it's one query and updatedAt stays: moving a category must not refuse an open edit of its name
    await tx.$executeRaw`
      UPDATE "Category" SET "displayOrder" = sorted.place
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS sorted(id, place)
      WHERE "Category".id = sorted.id`;
    if (ids.join() !== expectedIds.join()) {
      await saveAuditEvent(tx, actor, { action: "REORDERED", entity: "CATEGORY", id: null, name: null });
    }
    return getAdminCategories(tx);
  });
}
