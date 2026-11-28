import { startAuthentication, startRegistration } from "@simplewebauthn/browser";

/** JSON API 用の fetch。失敗時はサーバーのメッセージで Error を投げる。 */
async function api<T = unknown>(input: string, body?: unknown): Promise<T> {
  const res = await fetch(input, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message ?? `エラーが発生しました(${res.status})。`);
  }
  return (await res.json()) as T;
}

type AuthOptions = Parameters<typeof startAuthentication>[0]["optionsJSON"];
type RegOptions = Parameters<typeof startRegistration>[0]["optionsJSON"];

/** パスキーでログインする。 */
export async function loginWithPasskey(): Promise<void> {
  const optionsJSON = await api<AuthOptions>("/api/passkey/auth/options");
  const response = await startAuthentication({ optionsJSON });
  await api("/api/passkey/login", { response });
}

/** パスキーを作って登録する。signup を渡せば新規登録、省けばログイン中のユーザーへの追加。 */
async function registerPasskey(name: string, signup?: { username: string; invite: string }): Promise<void> {
  const optionsJSON = await api<RegOptions>("/api/passkey/register/options", signup ?? {});
  const response = await startRegistration({ optionsJSON });
  await api("/api/passkey/register/verify", { response, name });
}

export const signupWithPasskey = (signup: { username: string; invite: string }) => registerPasskey("", signup);
export const addPasskey = (name: string) => registerPasskey(name);

/** ブラウザのパスキー操作をユーザーが取り消したか。 */
export function isPasskeyCancel(err: unknown): boolean {
  return err instanceof Error && (err.name === "NotAllowedError" || err.name === "AbortError");
}
