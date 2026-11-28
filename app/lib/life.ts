import { splitDevices } from "./devices";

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

export interface NextCandidate {
  id: string;
  model: string;
  device: string;
  count: number;
  maxCycles: number | null;
  lastChargedAt: number | null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * まとまりの中で次に使う1本。寿命の目安に対して使った割合(回数 ÷ 目安)が一番小さいもの、
 * 同じなら最後に充電したのが一番古いもの(未記録が最優先)。2本未満なら null。
 * 目安がないものは、まとまりで目安があるものの中央値を目安とみなす(全部ないなら回数の比較になる)。
 */
function pickInGroup(list: NextCandidate[]): string | null {
  if (list.length < 2) return null;
  const fallback = median(list.flatMap((b) => (b.maxCycles ? [b.maxCycles] : []))) ?? 1;
  const max = (b: NextCandidate) => b.maxCycles || fallback;
  // 割合 a.count / max(a) と b.count / max(b) を、小数の誤差が出ないよう掛け算で比べる。
  const better = (a: NextCandidate, b: NextCandidate) => {
    const diff = a.count * max(b) - b.count * max(a);
    return diff < 0 || (diff === 0 && (a.lastChargedAt ?? -1) < (b.lastChargedAt ?? -1));
  };
  return list.reduce((best, b) => (better(b, best) ? b : best)).id;
}

/**
 * 次に使う1本を、対応機器ごとに選ぶ(型番が違っても同じ機器に使えるものは一緒に比べる)。
 * 対応機器が空のものは型番ごとに比べる(型番も空なら比べない)。
 * 返り値は バッテリー id → そのバッテリーが次に使う1本になる機器名(型番で比べた分は "")。
 */
export function pickNextByDevice(batteries: NextCandidate[]): Map<string, string[]> {
  const groups = new Map<string, { label: string; list: NextCandidate[] }>();
  const add = (key: string, label: string, b: NextCandidate) => {
    const g = groups.get(key) ?? { label, list: [] };
    g.list.push(b);
    groups.set(key, g);
  };
  for (const b of batteries) {
    const devices = splitDevices(b.device);
    for (const d of devices) add(`device:${d}`, d, b);
    if (devices.length === 0 && b.model) add(`model:${b.model}`, "", b);
  }
  const result = new Map<string, string[]>();
  for (const { label, list } of groups.values()) {
    const id = pickInGroup(list);
    if (id) result.set(id, [...(result.get(id) ?? []), label]);
  }
  return result;
}
