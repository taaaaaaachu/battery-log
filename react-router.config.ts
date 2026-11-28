import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  /**
   * React Router 自身の CSRF 判定(Origin とリクエスト URL のオリジンの比較)は使わない。
   * cloudflared の裏ではコンテナに http で届くため、リクエスト URL が http:// になり、
   * ブラウザの Origin(https://)と合わずに正しい送信まで 400 で弾かれる。
   * CSRF はルートのミドルウェア(sessionMiddleware → isCrossSiteWrite)が、環境変数 ORIGIN と
   * Origin ヘッダーを比べて GET 以外すべてに対して判定している。
   */
  allowedActionOrigins: ["**"],
} satisfies Config;
