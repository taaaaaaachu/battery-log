import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { applyMigrations } from "../../../../scripts/migrate.js";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;

/** 指定パスの SQLite に接続した drizzle インスタンスを作る。migrate なら起動時にマイグレーションも当てる。 */
export function createDb(dbPath: string, { migrate = false } = {}): Db {
  if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });
  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  if (migrate) applyMigrations(sqlite);
  sqlite.pragma("foreign_keys = ON");
  return drizzle(sqlite, { schema });
}

/** マイグレーション済みのインメモリ DB(テスト用)。 */
export const createTestDb = () => createDb(":memory:", { migrate: true });

let instance: Db | null = null;

/** アプリ実行時に使う DB。初回アクセスで開く。 */
export function getDb(): Db {
  // 本番は docker-entrypoint.sh で先に当てる。開発中はサーバーの起動ごとに当てる。
  instance ??= createDb(process.env.DATABASE_PATH ?? "./data/app.sqlite", { migrate: process.env.NODE_ENV !== "production" });
  return instance;
}

export { schema };
