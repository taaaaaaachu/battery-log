import { randomUUID } from "node:crypto";
import { and, count, desc, eq, inArray, isNull, max, type SQL } from "drizzle-orm";
import { normalizeDevices, splitDevices } from "../devices";
import { isStale, type LifeLevel, lifeLevel, pickNextByDevice } from "../life";
import type { Db } from "./db";
import { type BatteryRow, batteries, charges } from "./db/schema";

/** バッテリーと充電記録の操作。すべて userId で絞り、他人のデータには触れない。 */

// --- 入力 ---

/** フォームで入力する項目。 */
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

export type BatteryField = keyof BatteryInput;
const ALL_FIELDS: BatteryField[] = [
  "name",
  "model",
  "device",
  "purchasedOn",
  "note",
  "maxCycles",
  "initialCount",
  "staleDays",
];
/** 一括編集の対象にできる項目(名前は1本ずつ違うので外す)。 */
export const BULK_FIELDS: BatteryField[] = ALL_FIELDS.filter((f) => f !== "name");

/** フォームの指定した項目だけを検証して取り出す。失敗ならエラーメッセージ。 */
function parseFields(form: FormData, fields: BatteryField[]): Partial<BatteryInput> | string {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  /** 空欄なら null。 */
  const int = (k: string) => (text(k) === "" ? null : Number(text(k)));
  const inRange = (v: number | null, min: number, max: number) =>
    v !== null && Number.isInteger(v) && v >= min && v <= max;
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
      case "maxCycles":
        out.maxCycles = int(f);
        if (out.maxCycles !== null && !inRange(out.maxCycles, 1, 100000))
          return "寿命の目安は1以上の整数で入力してください。";
        break;
      case "initialCount":
        out.initialCount = int(f) ?? 0;
        if (!inRange(out.initialCount, 0, 100000)) return "これまでの充電回数は0以上の整数で入力してください。";
        break;
      case "staleDays":
        // 空欄は「知らせない」(0)。
        out.staleDays = int(f) ?? 0;
        if (!inRange(out.staleDays, 0, 3650)) return "警告までの日数は0〜3650の整数で入力してください。";
        break;
    }
  }
  return out;
}

/** フォームの値を検証して BatteryInput にする。失敗ならエラーメッセージ。 */
export function parseBatteryForm(form: FormData): BatteryInput | string {
  return parseFields(form, ALL_FIELDS) as BatteryInput | string;
}

// --- 読み出し ---

export interface BatterySummary extends BatteryRow {
  /** initialCount + 記録した回数。 */
  count: number;
  lastChargedAt: number | null;
  life: LifeLevel;
  /** 長く充電していない。 */
  stale: boolean;
}

/** 自分のバッテリー(id を渡せばその1本)だけに絞る条件。 */
function own(userId: string, id?: string): SQL {
  const byUser = eq(batteries.userId, userId);
  return (id && and(byUser, eq(batteries.id, id))) || byUser;
}

const byModelAndName = [batteries.model, batteries.name];

function summaries(db: Db, userId: string, batteryId?: string): BatterySummary[] {
  return db
    .select({ b: batteries, recorded: count(charges.id), lastChargedAt: max(charges.chargedAt) })
    .from(batteries)
    .leftJoin(charges, eq(charges.batteryId, batteries.id))
    .where(own(userId, batteryId))
    .groupBy(batteries.id)
    .orderBy(...byModelAndName)
    .all()
    .map(({ b, recorded, lastChargedAt }) => {
      const total = b.initialCount + recorded;
      return {
        ...b,
        count: total,
        lastChargedAt,
        life: lifeLevel(total, b.maxCycles),
        stale: isStale(lastChargedAt, b.createdAt, b.staleDays),
      };
    });
}

/**
 * 型番ごとにまとめた一覧(アーカイブしたものは除く)。型番が空のものは最後の「型番なし」へ。
 * device を渡すとその機器に対応するものだけ。
 * nextFor は、そのバッテリーが「次に使う1本」になる機器名(pickNextByDevice。型番で比べた分は "")。
 * 絞り込みに関係なく、アーカイブしていない全部から選ぶ。
 */
export function listBatteryGroups(
  db: Db,
  userId: string,
  device?: string,
): { model: string; batteries: (BatterySummary & { nextFor: string[] })[] }[] {
  const active = summaries(db, userId).filter((b) => b.archivedAt === null);
  const next = pickNextByDevice(active);
  const groups = new Map<string, (BatterySummary & { nextFor: string[] })[]>();
  for (const b of active) {
    if (device && !splitDevices(b.device).includes(device)) continue;
    groups.set(b.model, [...(groups.get(b.model) ?? []), { ...b, nextFor: next.get(b.id) ?? [] }]);
  }
  return [...groups]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : 0))
    .map(([model, batteries]) => ({ model, batteries }));
}

/** アーカイブしたバッテリー(新しくアーカイブした順)。 */
export function listArchived(db: Db, userId: string): (BatterySummary & { archivedAt: number })[] {
  return summaries(db, userId)
    .filter((b): b is BatterySummary & { archivedAt: number } => b.archivedAt !== null)
    .sort((a, b) => b.archivedAt - a.archivedAt);
}

/** 1本の詳細と充電の履歴(新しい順)。 */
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

/** ids のうち自分のバッテリー。ids が空なら、アーカイブしていない自分のバッテリー全部。 */
export function getBatteries(db: Db, userId: string, ids: string[]): BatteryRow[] {
  return db
    .select()
    .from(batteries)
    .where(
      ids.length > 0 ? and(own(userId), inArray(batteries.id, ids)) : and(own(userId), isNull(batteries.archivedAt)),
    )
    .orderBy(...byModelAndName)
    .all();
}

/** 入力候補にする、そのユーザーが使っている型番。 */
export function listModels(db: Db, userId: string): string[] {
  return db
    .selectDistinct({ model: batteries.model })
    .from(batteries)
    .where(own(userId))
    .orderBy(batteries.model)
    .all()
    .map((r) => r.model)
    .filter(Boolean);
}

/** 絞り込みと入力候補にする、アーカイブしていないバッテリーに書かれた対応機器。 */
export function listDevices(db: Db, userId: string): string[] {
  const rows = db
    .selectDistinct({ device: batteries.device })
    .from(batteries)
    .where(and(own(userId), isNull(batteries.archivedAt)))
    .all();
  return [...new Set(rows.flatMap((r) => splitDevices(r.device)))].sort((a, b) => a.localeCompare(b, "ja"));
}

// --- 書き込み ---

export function createBattery(db: Db, userId: string, input: BatteryInput): string {
  const id = randomUUID();
  db.insert(batteries)
    .values({ id, userId, ...input, createdAt: Date.now() })
    .run();
  return id;
}

type BatteryPatch = Partial<Omit<BatteryRow, "id" | "userId" | "createdAt">>;

/** 自分のバッテリーを書き換える。自分のものでなければ false。 */
function updateOwn(db: Db, userId: string, id: string, patch: BatteryPatch): boolean {
  return db.update(batteries).set(patch).where(own(userId, id)).run().changes > 0;
}

export const updateBattery = (db: Db, userId: string, id: string, input: BatteryInput) =>
  updateOwn(db, userId, id, input);

/** アーカイブする / 戻す。一覧から外すが履歴は残る。 */
export const setArchived = (db: Db, userId: string, id: string, archived: boolean, now = Date.now()) =>
  updateOwn(db, userId, id, { archivedAt: archived ? now : null });

/** QR コードでの記録を止める / 再開する。 */
export const setQrEnabled = (db: Db, userId: string, id: string, enabled: boolean) =>
  updateOwn(db, userId, id, { qrEnabled: enabled });

/** QR コードを作り直す(新しいトークンにする)。古い QR は読んでも見つからなくなる。 */
export const regenerateQrToken = (db: Db, userId: string, id: string) =>
  updateOwn(db, userId, id, { qrToken: randomUUID() });

export function deleteBattery(db: Db, userId: string, id: string): boolean {
  return db.delete(batteries).where(own(userId, id)).run().changes > 0;
}

// --- 一括編集 ---

/** 選んだバッテリーの各項目について、全部同じならその値を持つ(ばらばらの項目は入れない)。 */
export function commonValues(rows: BatteryInput[]): Partial<BatteryInput> {
  const out: Partial<BatteryInput> = {};
  for (const f of BULK_FIELDS) {
    if (rows.length > 0 && rows.every((r) => r[f] === rows[0][f])) Object.assign(out, { [f]: rows[0][f] });
  }
  return out;
}

/** 値がばらばらの項目について、出てくる値を「 | 」でつないだ表示用テキスト。空は「なし」。 */
export function mixedValueTexts(rows: BatteryInput[]): Partial<Record<BatteryField, string>> {
  const common = commonValues(rows);
  const out: Partial<Record<BatteryField, string>> = {};
  // 対応機器は見せるときにエスケープの \ を外す。
  const show = (r: BatteryInput, f: BatteryField) =>
    f === "device" ? splitDevices(r.device).join(" / ") : String(r[f] ?? "");
  for (const f of BULK_FIELDS) {
    if (f in common) continue;
    out[f] = [...new Set(rows.map((r) => show(r, f) || "なし"))].join(" | ");
  }
  return out;
}

/**
 * 一括編集。全部で同じ値だった項目だけをフォームから受け取り、まとめて書き換える。
 * ばらばらの項目は送られてきても無視する(画面で編集できないものを変えない)。
 */
export function bulkUpdateBatteries(
  db: Db,
  userId: string,
  ids: string[],
  form: FormData,
): { updated: number } | string {
  if (ids.length === 0) return "バッテリーが見つかりません。";
  const rows = getBatteries(db, userId, ids);
  if (rows.length === 0) return "バッテリーが見つかりません。";
  const editable = Object.keys(commonValues(rows)) as BatteryField[];
  const patch = parseFields(
    form,
    editable.filter((f) => form.has(f)),
  );
  if (typeof patch === "string") return patch;
  if (Object.keys(patch).length === 0) return { updated: 0 };
  const result = db
    .update(batteries)
    .set(patch)
    .where(
      and(
        own(userId),
        inArray(
          batteries.id,
          rows.map((r) => r.id),
        ),
      ),
    )
    .run();
  return { updated: result.changes };
}

// --- 充電の記録 ---

function ownsBattery(db: Db, userId: string, batteryId: string): boolean {
  return !!db.select({ id: batteries.id }).from(batteries).where(own(userId, batteryId)).get();
}

/** 充電を1回記録する。自分のバッテリーでなければ null。 */
export function addCharge(db: Db, userId: string, batteryId: string, at = Date.now()): string | null {
  if (!ownsBattery(db, userId, batteryId)) return null;
  const id = randomUUID();
  db.insert(charges).values({ id, batteryId, chargedAt: at }).run();
  return id;
}

/** 複数のバッテリーにまとめて充電を記録する(充電器で同時に充電したとき)。自分のものだけ。記録した id を返す。 */
export function addCharges(db: Db, userId: string, batteryIds: string[], at = Date.now()): string[] {
  return db.transaction(() =>
    batteryIds.map((id) => addCharge(db, userId, id, at)).filter((id): id is string => id !== null),
  );
}

/** 充電記録を消す(取り消し・誤記録)。自分のバッテリーの記録だけ。 */
export function deleteCharge(db: Db, userId: string, chargeId: string): boolean {
  const row = db.select({ batteryId: charges.batteryId }).from(charges).where(eq(charges.id, chargeId)).get();
  if (!row || !ownsBattery(db, userId, row.batteryId)) return false;
  return db.delete(charges).where(eq(charges.id, chargeId)).run().changes > 0;
}
