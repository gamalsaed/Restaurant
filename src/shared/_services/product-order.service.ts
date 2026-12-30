import "server-only";

import { Prisma } from "@/generated/prisma/client";

type Transaction = Prisma.TransactionClient;

// One change to the products at a time. Moving one also renumbers its neighbours,
// and two admins doing that at once could wait for each other forever
export const lockProducts = (tx: Transaction) => tx.$executeRaw`SELECT pg_advisory_xact_lock(7340021)`;

// Where each product stands in its category, the first is 1. The saved numbers can have gaps or repeat,
// old products all have 0. Archived ones have no place
export async function getPlaces(db: Transaction, products: { id: string; category: { id: string } }[]) {
  if (products.length === 0) return new Map<string, number>();
  const categoryIds = [...new Set(products.map(({ category }) => category.id))];
  const rows = await db.$queryRaw<{ id: string; place: number }[]>`
    SELECT "id", "place" FROM (
      SELECT "id", (ROW_NUMBER() OVER (PARTITION BY "categoryId" ORDER BY "displayOrder", "id"))::int AS "place"
      FROM "Product" WHERE "status" <> 'ARCHIVED' AND "categoryId" IN (${Prisma.join(categoryIds)})
    ) places WHERE "id" IN (${Prisma.join(products.map(({ id }) => id))})`;
  return new Map(rows.map(({ id, place }) => [id, place]));
}

// Puts the product exactly there and moves the others down. A number past the end means last.
// The others keep their updatedAt: nothing the admin typed changed, so an open form can still be saved
export const placeProduct = (tx: Transaction, id: string, categoryId: string, place: number) => tx.$executeRaw`
  WITH others AS (
    SELECT "id", ROW_NUMBER() OVER (ORDER BY "displayOrder", "id") AS n
    FROM "Product" WHERE "categoryId" = ${categoryId} AND "status" <> 'ARCHIVED' AND "id" <> ${id}
  ), places AS (
    SELECT "id", CASE WHEN n >= ${place}::int THEN n + 1 ELSE n END AS place FROM others
    UNION ALL SELECT ${id}, LEAST(${place}::int, (SELECT COUNT(*) + 1 FROM others))
  )
  UPDATE "Product" p SET "displayOrder" = places.place FROM places
  WHERE p."id" = places."id" AND p."displayOrder" <> places.place`;
