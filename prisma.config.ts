import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Prisma CLI (migrations, introspection) uses Neon's direct (unpooled) URL.
    // Falls back to DATABASE_URL or empty string so `prisma generate` works in CI without DB secrets.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
