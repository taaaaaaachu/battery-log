import type { Database } from "better-sqlite3";
export function applyMigrations(sqlite: Database, migrationsFolder?: string): void;
