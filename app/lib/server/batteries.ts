import { and, count, desc, eq, max } from "drizzle-orm";
import type { Db } from "./db";
import { batteries, charges, type BatteryRow } from "./db/schema";
import { newId } from "./invites";
import { lifeLevel, type LifeLevel } from "../life";
import { splitDevices } from "../devices";

/** バッテリーと充電記録の操作。すべて userId で絞り、他人のデータには触れない。 */

export interface BatteryInput {
  name: string;
  model: string;
  device: string;
  purchasedOn: string | null;
  note: string;
  maxCycles: number | null;
  initialCount: number;
}

export interface BatterySummary extends BatteryRow {
  /** initialCount + 記録した回数。 */
  count: number;
  lastChargedAt: number | null;
  life: LifeLevel;
}

/** フォームの値を検証して BatteryInput にする。失敗ならエラーメッセージ。 */
export function parseBatteryForm(form: FormData): BatteryInput | string {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const optInt = (k: string) => (text(k) === "" ? null : Number(text(k)));
  const name = text("name");
  if (!name || name.length > 50) return "名前は1〜50文字で入力してください。";
  if (text("model").length > 50) return "型番は50文字以内で入力してください。";
  if (text("device").length > 200) return "対応機器は200文字以内で入力してください。";
  if (text("note").length > 1000) return "メモは1000文字以内で入力してください。";
  const purchasedOn = text("purchasedOn") || null;
  if (purchasedOn && !/^\d{4}-\d{2}-\d{2}$/.test(purchasedOn)) return "購入日の形式が正しくありません。";
  const maxCycles = optInt("maxCycles");
  if (maxCycles !== null && !(Number.isInteger(maxCycles) && maxCycles > 0 && maxCycles <= 100000))
    return "寿命の目安は1以上の整数で入力してください。";
  const initialCount = optInt("initialCount") ?? 0;
  if (!(Number.isInteger(initialCount) && initialCount >= 0 && initialCount <= 100000))
    return "これまでの充電回数は0以上の整数で入力してください。";
  return { name, model: text("model"), device: text("device"), purchasedOn, note: text("note"), maxCycles, initialCount };
}

function summaries(db: Db, userId: string, batteryId?: string): BatterySummary[] {
  return db
    .select({ b: batteries, recorded: count(charges.id), lastChargedAt: max(charges.chargedAt) })
    .from(batteries)
    .leftJoin(charges, eq(charges.batteryId, batteries.id))
    .where(batteryId ? and(eq(batteries.userId, userId), eq(batteries.id, batteryId)) : eq(batteries.userId, userId))
    .groupBy(batteries.id)
    .orderBy(batteries.model, batteries.name)
    .all()
    .map(({ b, recorded, lastChargedAt }) => {
      const total = b.initialCount + recorded;
      return { ...b, count: total, lastChargedAt, life: lifeLevel(total, b.maxCycles) };
    });
}

/** 型番ごとにまとめた一覧。型番が空のものは最後の「型番なし」へ。device を渡すとその機器に対応するものだけ。 */
export function listBatteryGroups(db: Db, userId: string, device?: string): { model: string; batteries: BatterySummary[] }[] {
  const groups = new Map<string, BatterySummary[]>();
  for (const b of summaries(db, userId)) {
    if (device && !splitDevices(b.device).includes(device)) continue;
    groups.set(b.model, [...(groups.get(b.model) ?? []), b]);
  }
  return [...groups]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : 0))
    .map(([model, batteries]) => ({ model, batteries }));
}

export function getBattery(db: Db, userId: string, id: string) {
  const [battery] = summaries(db, userId, id);
  if (!battery) return null;
  const history = db
    .select({ id: charges.id, chargedAt: charges.chargedAt })
    .from(charges)
    .where(eq(charges.batteryId, id))
    .orderBy(desc(charges.chargedAt))
    .all();
  return { battery, history };
}

export function createBattery(db: Db, userId: string, input: BatteryInput): string {
  const id = newId();
  db.insert(batteries).values({ id, userId, ...input, createdAt: Date.now() }).run();
  return id;
}

export function updateBattery(db: Db, userId: string, id: string, input: BatteryInput): boolean {
  return db.update(batteries).set(input).where(and(eq(batteries.id, id), eq(batteries.userId, userId))).run().changes > 0;
}

export function deleteBattery(db: Db, userId: string, id: string): boolean {
  return db.delete(batteries).where(and(eq(batteries.id, id), eq(batteries.userId, userId))).run().changes > 0;
}

function ownsBattery(db: Db, userId: string, batteryId: string): boolean {
  return !!db.select({ id: batteries.id }).from(batteries).where(and(eq(batteries.id, batteryId), eq(batteries.userId, userId))).get();
}

/** 充電を1回記録する。自分のバッテリーでなければ null。 */
export function addCharge(db: Db, userId: string, batteryId: string, at = Date.now()): string | null {
  if (!ownsBattery(db, userId, batteryId)) return null;
  const id = newId();
  db.insert(charges).values({ id, batteryId, chargedAt: at }).run();
  return id;
}

/** 充電記録を消す(取り消し・誤記録)。自分のバッテリーの記録だけ。 */
export function deleteCharge(db: Db, userId: string, chargeId: string): boolean {
  const row = db.select({ batteryId: charges.batteryId }).from(charges).where(eq(charges.id, chargeId)).get();
  if (!row || !ownsBattery(db, userId, row.batteryId)) return false;
  return db.delete(charges).where(eq(charges.id, chargeId)).run().changes > 0;
}

/** 入力候補にする、そのユーザーが使っている型番。 */
export function listModels(db: Db, userId: string): string[] {
  return db
    .selectDistinct({ model: batteries.model })
    .from(batteries)
    .where(eq(batteries.userId, userId))
    .orderBy(batteries.model)
    .all()
    .map((r) => r.model)
    .filter(Boolean);
}

/** フィルターの選択肢にする、そのユーザーのバッテリーに書かれた対応機器。 */
export function listDevices(db: Db, userId: string): string[] {
  const rows = db.selectDistinct({ device: batteries.device }).from(batteries).where(eq(batteries.userId, userId)).all();
  return [...new Set(rows.flatMap((r) => splitDevices(r.device)))].sort((a, b) => a.localeCompare(b, "ja"));
}
