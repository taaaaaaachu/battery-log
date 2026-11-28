import { randomBytes } from "node:crypto";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/server";
import { COSEALG } from "@simplewebauthn/server/helpers";
import type { Db } from "./db";
import type { PasskeyRow } from "./db/schema";
import { getPasskey, recordPasskeyUse } from "./credentials";
import { isSecure, publicOrigin, readCookie, serializeCookie } from "./http";

/** WebAuthn(パスキー)の儀式まわり。RP ID / オリジンは公開オリジンから取る。 */

const RP_NAME = "Battery Log";
const CHALLENGE_TTL_MS = 1000 * 60 * 5;
/** 受け付ける公開鍵アルゴリズム。省くと Node 24 以降で実験的な Web Crypto API を呼び ExperimentalWarning が出る。 */
const SUPPORTED_ALGORITHM_IDS = [COSEALG.EdDSA, COSEALG.ES256, COSEALG.RS256];

/** 登録の待ち状態。signup = 未登録者の新規登録、add = ログイン中のユーザーへの追加。 */
export type RegistrationPending =
  | { kind: "signup"; userId: string; username: string; requireInvite: boolean; inviteCode: string }
  | { kind: "add"; userId: string };

type Purpose = "reg" | "auth";
interface Stored {
  challenge: string;
  pending?: RegistrationPending;
  expiresAt: number;
}

// ponytail: プロセス内メモリ。再起動で進行中の儀式は失敗する(やり直せば済む)。複数プロセス化するなら DB へ。
const store = new Map<string, Stored>();

const cookieName = (purpose: Purpose) => `wa_${purpose}`;

/** チャレンジを保存し、ブラウザと紐づける Cookie(Set-Cookie の値)を返す。 */
export function saveChallenge(
  request: Request,
  purpose: Purpose,
  challenge: string,
  pending?: RegistrationPending,
  now = Date.now(),
): string {
  for (const [k, v] of store) if (v.expiresAt <= now) store.delete(k);
  const key = randomBytes(16).toString("hex");
  store.set(`${purpose}:${key}`, { challenge, pending, expiresAt: now + CHALLENGE_TTL_MS });
  return serializeCookie(cookieName(purpose), key, {
    path: "/api",
    sameSite: "Strict",
    secure: isSecure(request),
    maxAgeSec: CHALLENGE_TTL_MS / 1000,
  });
}

/** チャレンジを取り出す(1回限り)。期限切れ・不明なら null。 */
export function takeChallenge(request: Request, purpose: Purpose, now = Date.now()): Omit<Stored, "expiresAt"> | null {
  const key = readCookie(request, cookieName(purpose));
  if (!key) return null;
  const entry = store.get(`${purpose}:${key}`);
  store.delete(`${purpose}:${key}`);
  if (!entry || entry.expiresAt <= now) return null;
  return { challenge: entry.challenge, pending: entry.pending };
}

function parseTransports(json: string | null): AuthenticatorTransport[] | undefined {
  return json ? (JSON.parse(json) as AuthenticatorTransport[]) : undefined;
}

function rp(request: Request) {
  const origin = publicOrigin(request);
  return { origin, rpID: new URL(origin).hostname };
}

export function registrationOptions(
  request: Request,
  user: { id: string; username: string },
  exclude: { id: string; transports: string | null }[],
) {
  return generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rp(request).rpID,
    userName: user.username,
    userID: new TextEncoder().encode(user.id),
    attestationType: "none",
    excludeCredentials: exclude.map((c) => ({ id: c.id, transports: parseTransports(c.transports) })),
    // ユーザー名なしログインのため端末に保存させる。パスワード代わりなので本人確認も必須。
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    supportedAlgorithmIDs: SUPPORTED_ALGORITHM_IDS,
  });
}

/** 登録応答を検証する。成功なら保存用の認証情報、失敗なら null。 */
export async function verifyRegistration(
  request: Request,
  response: RegistrationResponseJSON,
  expectedChallenge: string,
): Promise<Pick<PasskeyRow, "id" | "publicKey" | "counter" | "transports"> | null> {
  const { origin, rpID } = rp(request);
  try {
    const v = await verifyRegistrationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      supportedAlgorithmIDs: SUPPORTED_ALGORITHM_IDS,
    });
    if (!v.verified) return null;
    const { credential } = v.registrationInfo;
    return {
      id: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ? JSON.stringify(credential.transports) : null,
    };
  } catch {
    return null;
  }
}

export function authenticationOptions(request: Request) {
  // allowCredentials を空にして、端末に保存されたパスキーから選ばせる(ユーザー名不要)。
  return generateAuthenticationOptions({ rpID: rp(request).rpID, userVerification: "required" });
}

/** 認証応答を検証する。成功ならそのパスキー(使用記録を更新済み)、失敗なら null。 */
export async function verifyAuthentication(
  db: Db,
  request: Request,
  response: AuthenticationResponseJSON,
  expectedChallenge: string,
): Promise<PasskeyRow | null> {
  const passkey = typeof response?.id === "string" ? getPasskey(db, response.id) : undefined;
  if (!passkey) return null;
  const { origin, rpID } = rp(request);
  try {
    const v = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: passkey.id,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: passkey.counter,
        transports: parseTransports(passkey.transports),
      },
    });
    if (!v.verified) return null;
    recordPasskeyUse(db, passkey.id, v.authenticationInfo.newCounter);
    return passkey;
  } catch {
    return null;
  }
}
