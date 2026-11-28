/** 寿命の目安に対する充電回数の段階。none = 目安を設定していない。 */
export type LifeLevel = "none" | "ok" | "warn" | "over";

/** 80% 以上で warn、100% 以上で over。 */
export function lifeLevel(count: number, maxCycles: number | null): LifeLevel {
  if (!maxCycles) return "none";
  if (count >= maxCycles) return "over";
  if (count >= maxCycles * 0.8) return "warn";
  return "ok";
}
