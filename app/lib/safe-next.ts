/**
 * ログイン後の戻り先。自分のサイト内のパス(/ で始まり // や /\ で始まらない)だけ認め、
 * それ以外は / にする(外部サイトへ飛ばされるのを防ぐ)。
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
