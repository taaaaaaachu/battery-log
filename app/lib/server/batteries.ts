import { and, count, desc, eq, inArray, isNull, max } from "drizzle-orm";
import type { Db } from "./db";
import { batteries, charges, type BatteryRow } from "./db/schema";
import { newId } from "./invites";
import { isStale, lifeLevel, pickNext, type LifeLevel } from "../life";
import { normalizeDevices, splitDevices } from "../devices";

/** バッテリーと充電記録の操作。すべて userId で絞り、他人のデータには触れない。 */

export interface BatteryInput {
  name: string;
  model: string;
  device: string;
  purchasedOn: string | null;
  note: string;
  maxCycles: number | null;
  initialCount: number;
  staleDays: number;
}

export interface BatterySummary extends BatteryRow {
  /** initialCount + 記録した回数。 */
  count: number;
  lastChargedAt: number | null;
  life: LifeLevel;
  /** 長く充電していない。 */
  stale: boolean;
}

export type BatteryField = keyof BatteryInput;
const ALL_FIELDS: BatteryField[] = ["name", "model", "device", "purchasedOn", "note", "maxCycles", "initialCount", "staleDays"];
/** 一括編集の対象にできる項目(名前は1本ずつ違うので外す)。 */
export const BULK_FIELDS: BatteryField[] = ALL_FIELDS.filter((f) => f !== "name");

/** フォームの指定した項目だけを検証して取り出す。失敗ならエラーメッセージ。 */
function parseFields(form: FormData, fields: BatteryField[]): Partial<BatteryInput> | string {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const optInt = (k: string) => (text(k) === "" ? null : Number(text(k)));
  const out: Partial<BatteryInput> = {};
  for (const f of fields) {
    switch (f) {
      case "name":
        if (!text(f) || text(f).length > 50) return "名前は1〜50文字で入力してください。";
        out.name = text(f);
        break;
      case "model":
        if (text(f).length > 50) return "型番は50文字以内で入力してください。";
        out.model = text(f);
        break;
      case "device":
        if (text(f).length > 200) return "対応機器は200文字以内で入力してください。";
        out.device = normalizeDevices(text(f));
        break;
      case "note":
        if (text(f).length > 1000) return "メモは1000文字以内で入力してください。";
        out.note = text(f);
        break;
      case "purchasedOn":
        out.purchasedOn = text(f) || null;
        if (out.purchasedOn && !/^\d{4}-\d{2}-\d{2}$/.test(out.purchasedOn)) return "購入日の形式が正しくありません。";
        break;
      case "maxCycles": {
        const v = optInt(f);
        if (v !== null && !(Number.isInteger(v) && v > 0 && v <= 100000)) return "寿命の目安は1以上の整数で入力してください。";
        out.maxCycles = v;
        break;
      }
      case "staleDays": {
        // 空欄は「知らせない」(0)。
        const v = optInt(f) ?? 0;
        if (!(Number.isInteger(v) && v >= 0 && v <= 3650)) return "警告までの日数は0〜3650の整数で入力してください。";
        out.staleDays = v;
        break;
      }
      case "initialCount": {
        const v = optInt(f) ?? 0;
        if (!(Number.isInteger(v) && v >= 0 && v <= 100000)) return "これまでの充電回数は0以上の整数で入力してください。";
        out.initialCount = v;
        break;
      }
    }
  }
  return out;
}

/** フォームの値を検証して BatteryInput にする。失敗ならエラーメッセージ。 */
export function parseBatteryForm(form: FormData): BatteryInput | string {
  return parseFields(form, ALL_FIELDS) as BatteryInput | string;
}

/** 選んだバッテリーの各項目について、全部同じならその値、ばらばらなら undefined を返す。 */
export function commonValues(rows: BatteryInput[]): Partial<BatteryInput> {
  const out: Partial<BatteryInput> = {};
  for (const f of BULK_FIELDS) {
    if (rows.length > 0 && rows.every((r) => r[f] === rows[0][f])) Object.assign(out, { [f]: rows[0][f] });
  }
  return out;
}

/** 一括編集で読み込む、自分のバッテリー(見つからない id は除く)。 */
export function getBatteries(db: Db, userId: string, ids: string[]): BatteryRow[] {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(batteries)
    .where(and(eq(batteries.userId, userId), inArray(batteries.id, ids)))
    .orderBy(batteries.model, batteries.name)
    .all();
}

/**
 * 一括編集。全部で同じ値だった項目だけをフォームから受け取り、まとめて書き換える。
 * ばらばらの項目は送られてきても無視する(画面で編集できないものを変えない)。
 */
export function bulkUpdateBatteries(db: Db, userId: string, ids: string[], form: FormData): { updated: number } | string {
  const rows = getBatteries(db, userId, ids);
  if (rows.length === 0) return "バッテリーが見つかりません。";
  const editable = Object.keys(commonValues(rows)) as BatteryField[];
  const patch = parseFields(form, editable.filter((f) => form.has(f)));
  if (typeof patch === "string") return patch;
  if (Object.keys(patch).length === 0) return { updated: 0 };
  const result = db
    .update(batteries)
    .set(patch)
    .where(and(eq(batteries.userId, userId), inArray(batteries.id, rows.map((r) => r.id))))
    .run();
  return { updated: result.changes };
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
      return { ...b, count: total, lastChargedAt, life: lifeLevel(total, b.maxCycles), stale: isStale(lastChargedAt, b.createdAt, b.staleDays) };
    });
}

/**
 * 型番ごとにまとめた一覧。型番が空のものは最後の「型番なし」へ。device を渡すとその機器に対応するものだけ。
 * nextId は次に使う1本(型番なしのまとまりは別々の種類なので出さない)。
 */
export function listBatteryGroups(
  db: Db,
  userId: string,
  device?: string,
): { model: string; batteries: BatterySummary[]; nextId: string | null }[] {
  const groups = new Map<string, BatterySummary[]>();
  for (const b of summaries(db, userId)) {
    if (b.archivedAt !== null) continue;
    if (device && !splitDevices(b.device).includes(device)) continue;
    groups.set(b.model, [...(groups.get(b.model) ?? []), b]);
  }
  return [...groups]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : 0))
    .map(([model, batteries]) => ({ model, batteries, nextId: model ? pickNext(batteries) : null }));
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
  const rows = db
    .selectDistinct({ device: batteries.device })
    .from(batteries)
    .where(and(eq(batteries.userId, userId), isNull(batteries.archivedAt)))
    .all();
  return [...new Set(rows.flatMap((r) => splitDevices(r.device)))].sort((a, b) => a.localeCompare(b, "ja"));
}

/** 一括編集で値がばらばらの項目について、出てくる値を「 | 」でつないだ表示用テキスト。空は「なし」。 */
export function mixedValueTexts(rows: BatteryInput[]): Partial<Record<BatteryField, string>> {
  const common = commonValues(rows);
  const out: Partial<Record<BatteryField, string>> = {};
  // 対応機器は見せるときにエスケープの \ を外す。
  const show = (r: BatteryInput, f: BatteryField) => (f === "device" ? splitDevices(r.device).join(" / ") : String(r[f] ?? ""));
  for (const f of BULK_FIELDS) {
    if (f in common) continue;
    out[f] = [...new Set(rows.map((r) => show(r, f) || "なし"))].join(" | ");
  }
  return out;
}

/** 複数のバッテリーにまとめて充電を記録する(充電器で同時に充電したとき)。自分のものだけ。記録した id を返す。 */
export function addCharges(db: Db, userId: string, batteryIds: string[], at = Date.now()): string[] {
  return db.transaction(() => batteryIds.map((id) => addCharge(db, userId, id, at)).filter((id): id is string => id !== null));
}

/** QR ラベル用。ids があればそのうち自分のもの、なければ自分のバッテリー全部。 */
export function listBatteriesForLabels(db: Db, userId: string, ids: string[]): BatteryRow[] {
  if (ids.length > 0) return getBatteries(db, userId, ids);
  return db
    .select()
    .from(batteries)
    .where(and(eq(batteries.userId, userId), isNull(batteries.archivedAt)))
    .orderBy(batteries.model, batteries.name)
    .all();
}

/** アーカイブしたバッテリー(新しくアーカイブした順)。 */
export function listArchived(db: Db, userId: string): BatterySummary[] {
  return summaries(db, userId)
    .filter((b) => b.archivedAt !== null)
    .sort((a, b) => b.archivedAt! - a.archivedAt!);
}

/** アーカイブする / 戻す。自分のものだけ。 */
export function setArchived(db: Db, userId: string, id: string, archived: boolean, now = Date.now()): boolean {
  return (
    db
      .update(batteries)
      .set({ archivedAt: archived ? now : null })
      .where(and(eq(batteries.id, id), eq(batteries.userId, userId)))
      .run().changes > 0
  );
}

/** QR コードでの記録を止める / 再開する。自分のものだけ。 */
export function setQrEnabled(db: Db, userId: string, id: string, enabled: boolean): boolean {
  return db.update(batteries).set({ qrEnabled: enabled }).where(and(eq(batteries.id, id), eq(batteries.userId, userId))).run().changes > 0;
}

/** QR コードを作り直す(新しいトークンにする)。古い QR は読んでも見つからなくなる。自分のものだけ。 */
export function regenerateQrToken(db: Db, userId: string, id: string): boolean {
  return db.update(batteries).set({ qrToken: newId() }).where(and(eq(batteries.id, id), eq(batteries.userId, userId))).run().changes > 0;
}
