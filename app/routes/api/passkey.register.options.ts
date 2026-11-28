import { randomUUID } from "node:crypto";
import { isRecentlyVerified, validateUsername } from "~/lib/server/auth";
import { listPasskeyIds } from "~/lib/server/credentials";
import { getDb } from "~/lib/server/db";
import { jsonError } from "~/lib/server/http";
import { countUsers, precheckRegistration, REGISTER_ERROR_MESSAGES } from "~/lib/server/invites";
import { userContext } from "~/lib/server/session";
import { registrationOptions, saveChallenge } from "~/lib/server/webauthn";
import type { Route } from "./+types/passkey.register.options";

/** パスキー登録の開始。ログイン中なら追加(ログイン直後のみ)、未ログインなら新規登録(body: { username, invite })。 */
export async function action({ request, context }: Route.ActionArgs) {
  const db = getDb();
  const user = context.get(userContext);
  const json = (opts: { challenge: string }, cookie: string) =>
    Response.json(opts, { headers: { "Set-Cookie": cookie } });

  if (user) {
    if (!isRecentlyVerified(user.verifiedAt))
      throw jsonError(403, "パスキーを追加するには、ログインし直してください。");
    const opts = await registrationOptions(request, user, listPasskeyIds(db, user.id));
    return json(opts, saveChallenge(request, "reg", opts.challenge, { kind: "add", userId: user.id }));
  }

  const body = await request.json().catch(() => null);
  const username = String(body?.username ?? "").trim();
  const inviteCode = String(body?.invite ?? "").trim();
  const uErr = validateUsername(username);
  if (uErr) throw jsonError(400, uErr);
  const requireInvite = countUsers(db) > 0;
  // ブラウザでパスキーを作らせる前に弾けるものは弾く(作った後の失敗は端末に不要なパスキーが残る)。
  const pre = precheckRegistration(db, { username, requireInvite, inviteCode });
  if (pre) throw jsonError(pre === "username_taken" ? 409 : 400, REGISTER_ERROR_MESSAGES[pre]);

  const userId = randomUUID();
  const opts = await registrationOptions(request, { id: userId, username }, []);
  return json(
    opts,
    saveChallenge(request, "reg", opts.challenge, { kind: "signup", userId, username, requireInvite, inviteCode }),
  );
}
