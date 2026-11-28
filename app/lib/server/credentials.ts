import { and, asc, eq, ne } from "drizzle-orm";
import type { Db } from "./db";
import { type PasskeyRow, passkeys, sessions, users } from "./db/schema";

/** ユーザーの認証情報(パスワード 0〜1 + パスキー 0〜n)。「常にどちらか1つ以上」をここで保証する。 */

export interface PasskeySummary {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
}

export type CredentialResult = { ok: true } | { ok: false; error: "not_found" | "last_credential" };

export const DEFAULT_PASSKEY_NAME = "パスキー";

/** パスキー名を整える。空なら既定名。長すぎれば null。 */
export function normalizePasskeyName(name: unknown): string | null {
  const n = typeof name === "string" ? name.trim() : "";
  if (n.length > 50) return null;
  return n || DEFAULT_PASSKEY_NAME;
}

export function getCredentialSummary(db: Db, userId: string): { hasPassword: boolean; passkeys: PasskeySummary[] } {
  const user = db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId)).get();
  return {
    hasPassword: !!user?.passwordHash,
    passkeys: db
      .select({ id: passkeys.id, name: passkeys.name, createdAt: passkeys.createdAt, lastUsedAt: passkeys.lastUsedAt })
      .from(passkeys)
      .where(eq(passkeys.userId, userId))
      .orderBy(asc(passkeys.createdAt))
      .all(),
  };
}

export function getPasskey(db: Db, id: string): PasskeyRow | undefined {
  return db.select().from(passkeys).where(eq(passkeys.id, id)).get();
}

export function listPasskeyIds(db: Db, userId: string): { id: string; transports: string | null }[] {
  return db
    .select({ id: passkeys.id, transports: passkeys.transports })
    .from(passkeys)
    .where(eq(passkeys.userId, userId))
    .all();
}

export function addPasskey(db: Db, row: Omit<PasskeyRow, "lastUsedAt">): void {
  db.insert(passkeys).values(row).run();
}

export function recordPasskeyUse(db: Db, id: string, counter: number): void {
  db.update(passkeys).set({ counter, lastUsedAt: Date.now() }).where(eq(passkeys.id, id)).run();
}

/** パスキーを削除する。最後の認証情報なら拒否。操作端末以外のセッションは無効化する。 */
export function deletePasskey(db: Db, userId: string, id: string, keepSessionId: string): CredentialResult {
  return db.transaction((): CredentialResult => {
    const summary = getCredentialSummary(db, userId);
    if (!summary.passkeys.some((p) => p.id === id)) return { ok: false, error: "not_found" };
    if (!summary.hasPassword && summary.passkeys.length <= 1) return { ok: false, error: "last_credential" };
    db.delete(passkeys).where(eq(passkeys.id, id)).run();
    db.delete(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)))
      .run();
    return { ok: true };
  });
}
