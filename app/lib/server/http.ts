/** Cookie やオリジンなど、Request/Response まわりの小さな道具。 */

/** 公開オリジン。cloudflared の裏ではリクエスト URL が http になるので、本番は環境変数 ORIGIN で渡す。 */
export function publicOrigin(request: Request): string {
  return process.env.ORIGIN || new URL(request.url).origin;
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export interface CookieOptions {
  path?: string;
  maxAgeSec?: number;
  expires?: Date;
  sameSite?: "Lax" | "Strict";
  secure: boolean;
}

export function serializeCookie(name: string, value: string, o: CookieOptions): string {
  let s = `${name}=${encodeURIComponent(value)}; Path=${o.path ?? "/"}; HttpOnly; SameSite=${o.sameSite ?? "Lax"}`;
  if (o.maxAgeSec !== undefined) s += `; Max-Age=${o.maxAgeSec}`;
  if (o.expires) s += `; Expires=${o.expires.toUTCString()}`;
  if (o.secure) s += "; Secure";
  return s;
}

/** 公開オリジンが https のときだけ Secure を付ける(開発中の http://localhost でも動くように)。 */
export function isSecure(request: Request): boolean {
  return publicOrigin(request).startsWith("https:");
}

/**
 * CSRF 判定。状態を変えるメソッドは、Origin ヘッダーが公開オリジンと一致するものだけ通す。
 * ブラウザは POST などに必ず Origin を付けるので、無いものも拒否する。
 */
export function isCrossSiteWrite(request: Request): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;
  return request.headers.get("origin") !== publicOrigin(request);
}

/** クライアントの IP。cloudflared 経由なら CF-Connecting-IP に入る。 */
export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown"
  );
}

/** JSON API のエラー応答(クライアントは message を表示する)。 */
export function jsonError(status: number, message: string): Response {
  return Response.json({ message }, { status });
}
