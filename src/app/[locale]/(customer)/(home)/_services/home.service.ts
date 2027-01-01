import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import prisma from "@/lib/prisma";
import { readHomeContent } from "@/shared/_utils/home-content.utils";

// What customers may see. Banners and sections that are off stay on the server.
// The links are checked against the menu on the page itself, so a change in the menu counts there too
export async function getHomeContent() {
  "use cache";
  cacheTag("home");
  // The same as the menu
  cacheLife({ stale: 300, revalidate: 60, expire: 300 });

  const saved = await prisma.homeContent.findUnique({ where: { id: "home" }, select: { content: true } });
  const { hero, banners, sections } = readHomeContent(saved?.content);
  return {
    hero,
    banners: banners.filter(({ isActive }) => isActive),
    sections: sections.filter(({ isVisible }) => isVisible).map(({ name }) => name),
  };
}
