import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./app/lib/server/db/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: { url: process.env.DATABASE_PATH ?? "./data/app.sqlite" },
});
