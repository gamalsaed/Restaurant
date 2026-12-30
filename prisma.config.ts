import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // Only runs when someone asks for it: npx prisma db seed
    seed: "node prisma/sample-categories.mjs",
  },
  datasource: {
    // CLI needs the session pooler; the transaction pooler breaks migrations
    url: env("DIRECT_URL"),
  },
});
