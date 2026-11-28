import { beforeEach, describe, expect, it } from "vitest";
import {
  createSession,
  hashPassword,
  invalidateSession,
  isRecentlyVerified,
  validateSessionToken,
  verifyCredentials,
} from "./auth";
import { isAuthRateLimited, recordAuthFailure, resetUserAuthRateLimit } from "./authRateLimit";
import { deletePasskey } from "./credentials";
import type { Db } from "./db";
import { passkeys, sessions } from "./db/schema";
import { createTestDb } from "./db/test-db";
import { createInvite, INVITE_TTL_MS, registerUser } from "./invites";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const DAY = 86_400_000;

async function register(username: string, opts: { invite?: string } = {}) {
  return registerUser(db, {
    username,
    passwordHash: await hashPassword("password123"),
    requireInvite: opts.invite !== undefined,
    inviteCode: opts.invite,
  });
}

describe("registerUser", () => {
  it("最初の1人は招待なしで登録でき管理者になる。2人目は招待なしでは登録できない", async () => {
    const first = await register("alice");
    expect(first.ok && first.user.isAdmin).toBe(true);
    expect(await register("bob")).toEqual({ ok: false, error: "invite_required" });
  });

  it("招待コードは1回だけ使え、使った人は管理者にならない", async () => {
    const admin = await register("alice");
    if (!admin.ok) throw new Error();
    const { code } = createInvite(db, admin.user.id);
    const bob = await register("bob", { invite: code.toLowerCase() });
    expect(bob.ok && bob.user.isAdmin).toBe(false);
    expect(await register("carol", { invite: code })).toEqual({ ok: false, error: "invite_used" });
  });

  it("期限切れ・不明な招待コードとユーザー名の重複を拒否する", async () => {
    const admin = await register("alice");
    if (!admin.ok) throw new Error();
    const old = createInvite(db, admin.user.id, Date.now() - INVITE_TTL_MS - 1);
    expect(await register("bob", { invite: old.code })).toEqual({ ok: false, error: "invite_expired" });
    expect(await register("bob", { invite: "NOPE" })).toEqual({ ok: false, error: "invite_invalid" });
    const { code } = createInvite(db, admin.user.id);
    expect(await register("alice", { invite: code })).toEqual({ ok: false, error: "username_taken" });
  });
});

describe("パスワードとセッション", () => {
  it("正しいパスワードだけ通る", async () => {
    await register("alice");
    expect((await verifyCredentials(db, "alice", "password123"))?.username).toBe("alice");
    expect(await verifyCredentials(db, "alice", "wrong-password")).toBeNull();
    expect(await verifyCredentials(db, "nobody", "password123")).toBeNull();
  });

  it("期限切れは消し、残り15日を切ったら延長する。ログアウトで無効になる", async () => {
    const r = await register("alice");
    if (!r.ok) throw new Error();
    const now = Date.now();
    const { token } = createSession(db, r.user.id, now);
    expect(validateSessionToken(db, token, now)?.renewedExpiresAt).toBeNull();
    expect(validateSessionToken(db, token, now + 20 * DAY)?.renewedExpiresAt).toBe(now + 50 * DAY);
    expect(validateSessionToken(db, token, now + 51 * DAY)).toBeNull();
    expect(db.select().from(sessions).all()).toHaveLength(0);

    const s2 = createSession(db, r.user.id);
    invalidateSession(db, s2.token);
    expect(validateSessionToken(db, s2.token)).toBeNull();
  });

  it("パスキーの変更はログインから5分以内だけ", () => {
    const now = Date.now();
    expect(isRecentlyVerified(now - 4 * 60_000, now)).toBe(true);
    expect(isRecentlyVerified(now - 6 * 60_000, now)).toBe(false);
    expect(isRecentlyVerified(null, now)).toBe(false);
  });
});

describe("試行制限", () => {
  it("同じユーザー名で5回失敗するとブロックし、成功でユーザー単位は解除する", () => {
    for (let i = 0; i < 4; i++) recordAuthFailure("alice", "1.1.1.1", db);
    expect(isAuthRateLimited("alice", "2.2.2.2", db)).toBe(false);
    recordAuthFailure("alice", "1.1.1.1", db);
    expect(isAuthRateLimited("alice", "2.2.2.2", db)).toBe(true);
    resetUserAuthRateLimit("alice", db);
    expect(isAuthRateLimited("alice", "2.2.2.2", db)).toBe(false);
  });
});

describe("deletePasskey", () => {
  it("パスワードのないユーザーの最後のパスキーは消せない", () => {
    const passkey = {
      id: "cred1",
      publicKey: Buffer.from([1]),
      counter: 0,
      transports: null,
      name: "パスキー",
      createdAt: 0,
    };
    const r = registerUser(db, { username: "alice", passwordHash: null, passkey, requireInvite: false });
    if (!r.ok) throw new Error();
    const { token } = createSession(db, r.user.id);
    const sessionId = validateSessionToken(db, token)!.user.sessionId;
    expect(deletePasskey(db, r.user.id, "cred1", sessionId)).toEqual({ ok: false, error: "last_credential" });
    expect(db.select().from(passkeys).all()).toHaveLength(1);
  });
});
