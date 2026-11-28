import { randomBytes, randomUUID } from "node:crypto";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Db } from "./db";
import { type InviteRow, invites, type PasskeyRow, passkeys, type UserRow, users } from "./db/schema";

export const INVITE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7日

/** 読み間違えやすい 0/O/1/I を除いた 10 文字。 */
function newInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(10), (b) => chars[b % chars.length]).join("");
}

export function countUsers(db: Db): number {
  return db.select({ value: count() }).from(users).get()?.value ?? 0;
}

export function createInvite(db: Db, createdBy: string, now = Date.now()): InviteRow {
  for (let i = 0; i < 5; i++) {
    const row: InviteRow = {
      id: randomUUID(),
      code: newInviteCode(),
      createdBy,
      createdAt: now,
      expiresAt: now + INVITE_TTL_MS,
      usedBy: null,
      usedAt: null,
    };
    try {
      db.insert(invites).values(row).run();
      return row;
    } catch {
      // code の UNIQUE 衝突 → 生成し直し。
    }
  }
  throw new Error("招待コードの生成に失敗しました。");
}

export type InviteState = "active" | "used" | "expired";

export function inviteState(inv: Pick<InviteRow, "usedAt" | "expiresAt">, now = Date.now()): InviteState {
  if (inv.usedAt !== null) return "used";
  if (now >= inv.expiresAt) return "expired";
  return "active";
}

/** 招待を新しい順に返す。 */
export function listInvites(db: Db, now = Date.now()) {
  const invitee = alias(users, "invitee");
  return db
    .select({
      id: invites.id,
      code: invites.code,
      createdAt: invites.createdAt,
      expiresAt: invites.expiresAt,
      usedAt: invites.usedAt,
      invitee: invitee.username,
    })
    .from(invites)
    .leftJoin(invitee, eq(invites.usedBy, invitee.id))
    .orderBy(desc(invites.createdAt))
    .all()
    .map((r) => ({ ...r, state: inviteState(r, now) }));
}

export type RegisterError = "invite_required" | "invite_invalid" | "invite_used" | "invite_expired" | "username_taken";

export const REGISTER_ERROR_MESSAGES: Record<RegisterError, string> = {
  invite_required: "招待コードを入力してください。",
  invite_invalid: "招待コードが正しくありません。",
  invite_used: "この招待コードは使用済みです。",
  invite_expired: "この招待コードは有効期限が切れています。",
  username_taken: "このユーザー名は既に使われています。",
};

function findInvite(db: Db, code: string, now: number): { invite: InviteRow } | { error: RegisterError } {
  const invite = db.select().from(invites).where(eq(invites.code, code.trim().toUpperCase())).get();
  if (!invite) return { error: "invite_invalid" };
  const state = inviteState(invite, now);
  if (state === "used") return { error: "invite_used" };
  if (state === "expired") return { error: "invite_expired" };
  return { invite };
}

/** パスキーを作らせる前に、弾けるものを弾く(確定の検証は registerUser のトランザクション内)。 */
export function precheckRegistration(
  db: Db,
  p: { username: string; requireInvite: boolean; inviteCode: string },
): RegisterError | null {
  if (p.requireInvite) {
    const found = findInvite(db, p.inviteCode, Date.now());
    if ("error" in found) return found.error;
  }
  const taken = db.select({ id: users.id }).from(users).where(eq(users.username, p.username.trim())).get();
  return taken ? "username_taken" : null;
}

export type RegisterResult = { ok: true; user: UserRow } | { ok: false; error: RegisterError };

/**
 * ユーザーを作る。requireInvite=false はユーザーが 0 人のときだけ通り、管理者になる。
 * requireInvite=true は招待コードを検証して消費する。すべて 1 トランザクションで行う。
 */
export function registerUser(
  db: Db,
  p: {
    id?: string;
    username: string;
    passwordHash: string | null;
    passkey?: Omit<PasskeyRow, "userId" | "lastUsedAt">;
    requireInvite: boolean;
    inviteCode?: string;
  },
  now = Date.now(),
): RegisterResult {
  if (!p.passwordHash && !p.passkey) throw new Error("パスワードかパスキーのどちらかが必要です。");
  return db.transaction((tx): RegisterResult => {
    let invite: InviteRow | undefined;
    if (p.requireInvite) {
      const found = findInvite(tx, p.inviteCode ?? "", now);
      if ("error" in found) return { ok: false, error: found.error };
      invite = found.invite;
    } else if (countUsers(tx) > 0) {
      // 呼び出し側の確認と競合しうるので、トランザクション内でも確かめる。
      return { ok: false, error: "invite_required" };
    }

    const user: UserRow = {
      id: p.id ?? randomUUID(),
      username: p.username.trim(),
      passwordHash: p.passwordHash,
      isAdmin: !p.requireInvite,
      createdAt: now,
    };
    try {
      tx.insert(users).values(user).run();
    } catch (cause) {
      if ((cause as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE")
        return { ok: false, error: "username_taken" };
      throw cause;
    }
    if (p.passkey)
      tx.insert(passkeys)
        .values({ ...p.passkey, userId: user.id })
        .run();
    if (invite) {
      tx.update(invites)
        .set({ usedBy: user.id, usedAt: now })
        .where(and(eq(invites.id, invite.id), isNull(invites.usedAt)))
        .run();
    }
    return { ok: true, user };
  });
}
