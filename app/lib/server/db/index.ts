import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;

/** 開いた SQLite を drizzle で包む。 */
export function wrapDb(sqlite: Database.Database): Db {
  sqlite.pragma("foreign_keys = ON");
  return drizzle(sqlite, { schema });
}

let instance: Db | null = null;

/**
 * アプリ実行時に使う DB。初回アクセスで開く。
 * マイグレーションは起動の前に当てておく(開発は pnpm dev、本番は docker-entrypoint.sh が scripts/migrate.js を呼ぶ)。
 */
export function getDb(): Db {
  if (!instance) {
    const path = process.env.DATABASE_PATH ?? "./data/app.sqlite";
    mkdirSync(dirname(path), { recursive: true });
    const sqlite = new Database(path);
    sqlite.pragma("journal_mode = WAL");
    instance = wrapDb(sqlite);
  }
  return instance;
}
