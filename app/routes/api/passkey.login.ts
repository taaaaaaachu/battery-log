import { createSession } from "~/lib/server/auth";
import { getDb } from "~/lib/server/db";
import { jsonError } from "~/lib/server/http";
import { sessionCookie } from "~/lib/server/session";
import { takeChallenge, verifyAuthentication } from "~/lib/server/webauthn";
import type { Route } from "./+types/passkey.login";

/** パスキーでログインする。body: { response }。署名の検証なので試行制限の対象外。 */
export async function action({ request }: Route.ActionArgs) {
  const stored = takeChallenge(request, "auth");
  if (!stored) throw jsonError(400, "ログインの有効期限が切れました。もう一度お試しください。");
  const body = await request.json().catch(() => null);
  const db = getDb();
  const passkey = await verifyAuthentication(db, request, body?.response, stored.challenge);
  if (!passkey) throw jsonError(401, "パスキーでログインできませんでした。");
  const { token, expiresAt } = createSession(db, passkey.userId);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(request, token, expiresAt) } });
}
