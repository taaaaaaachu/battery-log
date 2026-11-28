import Database from "better-sqlite3";
import { applyMigrations } from "../../../../scripts/migrate.js";
import { type Db, wrapDb } from ".";

/** マイグレーション済みのインメモリ DB(テスト用)。 */
export function createTestDb(): Db {
  const sqlite = new Database(":memory:");
  applyMigrations(sqlite);
  return wrapDb(sqlite);
}
