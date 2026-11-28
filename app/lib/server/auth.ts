import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { eq } from "drizzle-orm";
import type { Db } from "./db";
import { sessions, type UserRow, users } from "./db/schema";

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30日
const SESSION_RENEW_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 15; // 残り15日を切ったら延長
/** パスキーの追加・削除を許す、ログインからの猶予。 */
export const RECENT_AUTH_MS = 1000 * 60 * 5;

// argon2 パラメータ(OWASP 推奨相当)。
const ARGON2_OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isRecentlyVerified(verifiedAt: number | null, now = Date.now()): boolean {
  return verifiedAt !== null && now - verifiedAt < RECENT_AUTH_MS;
}

export function validateUsername(username: string): string | null {
  const u = username.trim();
  if (u.length < 3 || u.length > 32) return "ユーザー名は3〜32文字にしてください。";
  if (!/^[A-Za-z0-9_.-]+$/.test(u)) return "ユーザー名は英数字と _ . - のみ使えます。";
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 8 || password.length > 256) return "パスワードは8〜256文字にしてください。";
  return null;
}

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTS);
}

/** ユーザー名+パスワードを検証し、一致すればユーザーを返す。 */
export async function verifyCredentials(db: Db, username: string, password: string): Promise<UserRow | null> {
  const user = db.select().from(users).where(eq(users.username, username.trim())).get();
  if (!user?.passwordHash) {
    // ユーザー不在・パスワードなしでも同じだけ時間をかけ、有無をタイミングで漏らさない。
    await hash(password, ARGON2_OPTS).catch(() => undefined);
    return null;
  }
  const ok = await verify(user.passwordHash, password).catch(() => false);
  return ok ? user : null;
}

export interface SessionUser {
  id: string;
  username: string;
  isAdmin: boolean;
  sessionId: string;
  verifiedAt: number | null;
}

/** 新しいセッションを作り、Cookie に入れる生トークンを返す。 */
export function createSession(db: Db, userId: string, now = Date.now()): { token: string; expiresAt: number } {
  const token = randomBytes(32).toString("hex");
  const expiresAt = now + SESSION_TTL_MS;
  db.insert(sessions)
    .values({ id: hashSessionToken(token), userId, expiresAt, verifiedAt: now })
    .run();
  return { token, expiresAt };
}

/** トークンを検証する。期限切れは破棄、残り僅かなら延長して新しい期限を返す。 */
export function validateSessionToken(
  db: Db,
  token: string,
  now = Date.now(),
): { user: SessionUser; renewedExpiresAt: number | null } | null {
  const id = hashSessionToken(token);
  const row = db
    .select({ s: sessions, username: users.username, isAdmin: users.isAdmin })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id))
    .get();
  if (!row) return null;
  if (now >= row.s.expiresAt) {
    db.delete(sessions).where(eq(sessions.id, id)).run();
    return null;
  }
  let renewedExpiresAt: number | null = null;
  if (row.s.expiresAt - now < SESSION_RENEW_THRESHOLD_MS) {
    renewedExpiresAt = now + SESSION_TTL_MS;
    db.update(sessions).set({ expiresAt: renewedExpiresAt }).where(eq(sessions.id, id)).run();
  }
  return {
    user: {
      id: row.s.userId,
      username: row.username,
      isAdmin: row.isAdmin,
      sessionId: id,
      verifiedAt: row.s.verifiedAt,
    },
    renewedExpiresAt,
  };
}

export function invalidateSession(db: Db, token: string): void {
  db.delete(sessions)
    .where(eq(sessions.id, hashSessionToken(token)))
    .run();
}
