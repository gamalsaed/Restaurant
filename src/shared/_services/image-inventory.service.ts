import "server-only";

import { z } from "zod";
import prisma from "@/lib/prisma";
import { homeContentSchema } from "../_schemas/home-content.schema";
import { getImageStorageUrl, imageBucket } from "../_utils/product-image.utils";

const objects = z.array(z.object({ name: z.string(), id: z.string().nullable() }));
const photo = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.webp$/i;
const limit = 100;

// Candidates only: another application or an unsaved form may still use a file.
export async function getImageInventory(folder: "products" | "home", offset: number) {
  const base = getImageStorageUrl();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!base || !key) return null;

  const response = await fetch(new URL("/storage/v1/object/list/" + imageBucket, base), {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ prefix: folder, limit, offset, sortBy: { column: "name", order: "asc" } }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return null;
  const entries = objects.safeParse(await response.json());
  if (!entries.success) return null;
  const urls = entries.data.filter(file => file.id && photo.test(file.name))
    .map(file => base + folder + "/" + file.name);
  const [products, home] = await prisma.$transaction([
    prisma.product.findMany({ where: { imageUrl: { in: urls } }, select: { imageUrl: true } }),
    prisma.homeContent.findUnique({ where: { id: "home" }, select: { content: true } }),
  ]);
  const content = home && homeContentSchema.safeParse(home.content);
  if (content && !content.success) return null;
  const used = new Set(products.map(product => product.imageUrl));
  if (content?.success) {
    used.add(content.data.hero?.image?.url ?? null);
    for (const banner of content.data.banners) used.add(banner.image.url);
  }
  return {
    inspected: urls.length,
    candidates: urls.filter(url => !used.has(url)),
    next: entries.data.length === limit ? offset + limit : null,
  };
}
