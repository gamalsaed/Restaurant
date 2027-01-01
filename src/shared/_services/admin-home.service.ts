import "server-only";

import { getMenu } from "@/app/[locale]/(customer)/products/_services/product.service";
import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { AuditActor } from "../_types/admin-activity.types";
import type { AdminHome, HomeContent, HomeUpdate } from "../_types/home-content.types";
import { readHomeContent } from "../_utils/home-content.utils";
import { ConflictError, ServiceError } from "../_utils/service-error.utils";
import { getChanges, saveAuditEvent } from "./audit.service";

// Check requireAdmin("home.manage") before calling any of these. The actor must come from it too

const where = { id: "home" };

const changedError = () => new ConflictError("HOME_CHANGED", "The home page was changed by someone else");

export async function getAdminHome(): Promise<AdminHome> {
  const [saved, { categories, products }] = await Promise.all([prisma.homeContent.findUnique({ where }), getMenu()]);
  const toTarget = ({ slug, nameAr, nameEn }: AdminHome["targets"]["products"][number]) => ({ slug, nameAr, nameEn });
  return {
    content: readHomeContent(saved?.content),
    version: saved?.updatedAt.toISOString() ?? null,
    targets: { categories: categories.map(toTarget), products: products.map(toTarget) },
  };
}

// They have to exist, but not to be on sale now. The page itself skips what customers can't open
async function checkTargets({ hero, banners }: HomeContent) {
  const targets = [...banners, ...(hero ? [hero] : [])].map(({ target }) => target);
  const slugs = (type: "CATEGORY" | "PRODUCT") => [
    ...new Set(targets.flatMap((target) => (target.type === type ? [target.slug] : []))),
  ];
  const [categories, products] = [slugs("CATEGORY"), slugs("PRODUCT")];
  const [foundCategories, foundProducts] = await Promise.all([
    prisma.category.count({ where: { slug: { in: categories } } }),
    prisma.product.count({ where: { slug: { in: products } } }),
  ]);
  if (foundCategories !== categories.length || foundProducts !== products.length) {
    throw new ServiceError("not-found", "A link goes to something that is not on the menu");
  }
}

// The history says which part changed, never the texts
const getAuditValues = ({ hero, banners, sections }: HomeContent) => ({
  homeHero: JSON.stringify(hero),
  homeBanners: JSON.stringify(banners),
  homeSections: JSON.stringify(sections),
});

export async function saveHome(actor: AuditActor, { content, expected }: HomeUpdate): Promise<AdminHome> {
  await checkTargets(content);
  try {
    await prisma.$transaction(async (tx) => {
      const saved = await tx.homeContent.findUnique({ where });
      if ((saved?.updatedAt.toISOString() ?? null) !== expected.version) throw changedError();

      if (saved) {
        // The version is checked in the same query, so two saves at once can't both pass
        await tx.homeContent.update({ where: { ...where, updatedAt: saved.updatedAt }, data: { content } });
      } else {
        await tx.homeContent.create({ data: { ...where, content } });
      }
      await saveAuditEvent(tx, actor, {
        action: "UPDATED",
        entity: "HOME",
        id: null,
        name: null,
        changes: getChanges(getAuditValues(readHomeContent(saved?.content)), getAuditValues(content)),
      });
    });
  } catch (error) {
    // P2002: another save made the row first. P2025: no row has that date any more
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025"].includes(error.code)) {
      throw changedError();
    }
    throw error;
  }
  return getAdminHome();
}
