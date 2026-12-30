// The categories that the sample products belong to, found by slug.
// Run: npx prisma db seed (README.md says when)
// Safe to run again: a category that is already there stays as the admin left it
import "dotenv/config";
import pg from "pg";

const categories = [
  ["combos", "وجبات كومبو", "Combos"],
  ["kebda", "الكبدة", "Liver"],
  ["hawawshi", "الحواوشي", "Hawawshi"],
  ["sandwiches", "السندوتشات", "Sandwiches"],
  ["plates", "الأطباق", "Plates"],
  ["pasta", "المكرونات", "Pasta"],
  ["by-kilo", "البيع بالكيلو", "By the kilo"],
  ["sides", "الإضافات", "Sides"],
];

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

try {
  // One query, so either all of them are saved or none
  const { rowCount } = await db.query(
    `INSERT INTO "Category" (id, slug, "nameAr", "nameEn", "displayOrder", "updatedAt")
     SELECT 'sample-' || slug, slug, "nameAr", "nameEn", place, now()
     FROM unnest($1::text[], $2::text[], $3::text[]) WITH ORDINALITY AS sample(slug, "nameAr", "nameEn", place)
     ON CONFLICT (slug) DO NOTHING`,
    [0, 1, 2].map((column) => categories.map((category) => category[column])),
  );
  console.log(`Added ${rowCount} of ${categories.length} categories, the rest were already there`);
} finally {
  await db.end();
}
