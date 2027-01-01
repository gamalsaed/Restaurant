import { connection } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/api-auth";
import { can } from "@/lib/permissions";
import { privateResponse } from "@/lib/private-response";
import { getImageInventory } from "@/shared/_services/image-inventory.service";

// Protected: inventory spans both the menu and the home page.
export async function GET(request: Request) {
  await connection();
  return privateResponse(async () => {
    const { role } = await requireAdmin("settings.manage");
    if (!can(role, "home.manage") || !can(role, "menu.manage")) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    const query = new URL(request.url).searchParams;
    const folder = z.enum(["products", "home"]).parse(query.get("folder"));
    const offset = z.coerce.number().int().min(0).max(1000000).parse(query.get("offset") ?? 0);
    const data = await getImageInventory(folder, offset);
    return data ? Response.json(data) : Response.json({ error: "Inventory unavailable" }, { status: 503 });
  });
}
