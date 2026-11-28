import { createContext, type MiddlewareFunction, redirect } from "react-router";
import { createSession, type SessionUser, validateSessionToken } from "./auth";
import { type Db, getDb } from "./db";
import { isCrossSiteWrite, isSecure, readCookie, serializeCookie } from "./http";

export const SESSION_COOKIE = "session";

/** ログイン中のユーザー(未ログインなら null)。ルートのミドルウェアが入れる。 */
export const userContext = createContext<SessionUser | null>(null);

export function sessionCookie(request: Request, token: string, expiresAt: number): string {
  return serializeCookie(SESSION_COOKIE, token, { secure: isSecure(request), expires: new Date(expiresAt) });
}

export function clearSessionCookie(request: Request): string {
  return serializeCookie(SESSION_COOKIE, "", { secure: isSecure(request), maxAgeSec: 0 });
}

/** セッションを作り、その Cookie を付けて to へリダイレクトする Response を返す。 */
export function logIn(db: Db, request: Request, userId: string, to = "/"): Response {
  const { token, expiresAt } = createSession(db, userId);
  return redirect(to, { headers: { "Set-Cookie": sessionCookie(request, token, expiresAt) } });
}

/**
 * ルートのミドルウェア。別オリジンからの書き込みを 403 で止め、セッションを検証して userContext に入れる。
 * 期限を延長したときは応答に Cookie を付け直す。
 */
export const sessionMiddleware: MiddlewareFunction<Response> = async ({ request, context }, next) => {
  if (isCrossSiteWrite(request)) throw new Response("別のサイトからのリクエストは受け付けません。", { status: 403 });

  const token = readCookie(request, SESSION_COOKIE);
  const result = token ? validateSessionToken(getDb(), token) : null;
  context.set(userContext, result?.user ?? null);

  const response = await next();
  if (token && !result) response.headers.append("Set-Cookie", clearSessionCookie(request));
  if (token && result?.renewedExpiresAt) {
    response.headers.append("Set-Cookie", sessionCookie(request, token, result.renewedExpiresAt));
  }
  return response;
};

/** ログイン必須のレイアウトで使うミドルウェア。未ログインなら、開こうとしていた画面を next に付けて /login へ。 */
export const requireUserMiddleware: MiddlewareFunction<Response> = async ({ request, context }) => {
  if (context.get(userContext)) return;
  const url = new URL(request.url);
  const here = url.pathname + url.search;
  throw redirect(here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`);
};

/** loader/action からログイン中のユーザーを取り出す(requireUserMiddleware の下で使う)。 */
export function currentUser(context: { get: (c: typeof userContext) => SessionUser | null }): SessionUser {
  const user = context.get(userContext);
  if (!user) throw redirect("/login");
  return user;
}
