import { createSession, isRecentlyVerified } from "~/lib/server/auth";
import { addPasskey, normalizePasskeyName } from "~/lib/server/credentials";
import { getDb } from "~/lib/server/db";
import { jsonError } from "~/lib/server/http";
import { REGISTER_ERROR_MESSAGES, registerUser } from "~/lib/server/invites";
import { sessionCookie, userContext } from "~/lib/server/session";
import { takeChallenge, verifyRegistration } from "~/lib/server/webauthn";
import type { Route } from "./+types/passkey.register.verify";

/** パスキー登録の完了。body: { response, name }。 */
export async function action({ request, context }: Route.ActionArgs) {
  const stored = takeChallenge(request, "reg");
  if (!stored?.pending) throw jsonError(400, "登録の有効期限が切れました。もう一度お試しください。");
  const { pending } = stored;

  const body = await request.json().catch(() => null);
  const name = normalizePasskeyName(body?.name);
  if (name === null) throw jsonError(400, "パスキー名は50文字以内にしてください。");
  const cred = await verifyRegistration(request, body?.response, stored.challenge);
  if (!cred) throw jsonError(400, "パスキーを確認できませんでした。");
  const passkey = { ...cred, name, createdAt: Date.now() };
  const db = getDb();

  if (pending.kind === "add") {
    const user = context.get(userContext);
    if (!user || user.id !== pending.userId || !isRecentlyVerified(user.verifiedAt))
      throw jsonError(403, "権限がありません。");
    try {
      addPasskey(db, { ...passkey, userId: user.id });
    } catch {
      throw jsonError(409, "このパスキーは登録済みです。");
    }
    return Response.json({ ok: true });
  }

  // 招待・最初の1人かどうかはトランザクション内で改めて確かめる。
  const result = registerUser(db, {
    id: pending.userId,
    username: pending.username,
    passwordHash: null,
    passkey,
    requireInvite: pending.requireInvite,
    inviteCode: pending.inviteCode,
  });
  if (!result.ok) throw jsonError(result.error === "username_taken" ? 409 : 400, REGISTER_ERROR_MESSAGES[result.error]);
  const { token, expiresAt } = createSession(db, result.user.id);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(request, token, expiresAt) } });
}
