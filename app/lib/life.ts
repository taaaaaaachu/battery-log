/** 寿命の目安に対する充電回数の段階。none = 目安を設定していない。 */
export type LifeLevel = "none" | "ok" | "warn" | "over";

/** 80% 以上で warn、100% 以上で over。 */
export function lifeLevel(count: number, maxCycles: number | null): LifeLevel {
  if (!maxCycles) return "none";
  if (count >= maxCycles) return "over";
  if (count >= maxCycles * 0.8) return "warn";
  return "ok";
}

/**
 * 長く充電していないか。リチウム電池は放置すると自己放電で傷むので知らせる。
 * staleDays はユーザーが決める日数(0 なら知らせない)。一度も記録がなければ、登録した日から数える。
 */
export function isStale(lastChargedAt: number | null, createdAt: number, staleDays: number, now = Date.now()): boolean {
  return staleDays > 0 && now - (lastChargedAt ?? createdAt) >= staleDays * 86_400_000;
}

/**
 * 同じ型番の中で次に使う1本。回数が一番少ないもの、同じなら最後に充電したのが一番古いもの
 * (一度も記録がなければ最も古い扱い)。2本未満なら null。
 */
export function pickNext<T extends { id: string; count: number; lastChargedAt: number | null }>(
  list: T[],
): string | null {
  if (list.length < 2) return null;
  const best = list.reduce((a, b) =>
    b.count < a.count || (b.count === a.count && (b.lastChargedAt ?? -1) < (a.lastChargedAt ?? -1)) ? b : a,
  );
  return best.id;
}
