import { randomUUID } from "node:crypto";
import { and, eq, inArray, max } from "drizzle-orm";
import { addCharge } from "./batteries";
import type { Db } from "./db";
import { batteries, charges, pendingCharges } from "./db/schema";

/**
 * QR を読んだときの記録。
 * - 持ち主がログイン中なら、そのまま充電を記録する。
 * - それ以外(未ログイン・別の人)は仮の記録にし、持ち主が次のログインで確定か破棄を選ぶ。
 * - QR を止めているバッテリーは、誰が読んでも記録しない。
 * - 同じバッテリーに短い間(SCAN_WINDOW_MS)に続けて読まれたら、2回目以降は無視する
 *   (読み直しや二度読みで回数が増えないように)。最初の記録だけが残る。
 * QR の URL に入っているトークン(推測できない UUID)を知っていることが、記録してよい条件になる。
 */

export const SCAN_WINDOW_MS = 10 * 60 * 1000;

export type ScanResult =
  | { kind: "not_found" }
  | { kind: "disabled" }
  | { kind: "charged"; chargeId: string }
  | { kind: "pending"; pendingId: string }
  | { kind: "ignored" };

/** QR のトークンが指すバッテリー。作り直す前の古いトークンなら null。 */
export function findScanTarget(db: Db, token: string) {
  return (
    db
      .select({
        batteryId: batteries.id,
        name: batteries.name,
        userId: batteries.userId,
        qrEnabled: batteries.qrEnabled,
      })
      .from(batteries)
      .where(eq(batteries.qrToken, token))
      .get() ?? null
  );
}

function lastActivity(db: Db, batteryId: string): number {
  const c =
    db
      .select({ v: max(charges.chargedAt) })
      .from(charges)
      .where(eq(charges.batteryId, batteryId))
      .get()?.v ?? 0;
  const p =
    db
      .select({ v: max(pendingCharges.scannedAt) })
      .from(pendingCharges)
      .where(eq(pendingCharges.batteryId, batteryId))
      .get()?.v ?? 0;
  return Math.max(c, p);
}

export function recordScan(db: Db, viewerId: string | null, token: string, now = Date.now()): ScanResult {
  return db.transaction((): ScanResult => {
    const target = findScanTarget(db, token);
    if (!target) return { kind: "not_found" };
    const { batteryId } = target;
    if (!target.qrEnabled) return { kind: "disabled" };
    if (now - lastActivity(db, batteryId) < SCAN_WINDOW_MS) return { kind: "ignored" };
    if (viewerId === target.userId) {
      const chargeId = addCharge(db, viewerId, batteryId, now);
      if (chargeId) return { kind: "charged", chargeId };
    }
    const pendingId = randomUUID();
    db.insert(pendingCharges).values({ id: pendingId, batteryId, scannedAt: now }).run();
    return { kind: "pending", pendingId };
  });
}

/** 読んだ人がその場で取り消す(仮の記録)。id は読んだ画面の URL にしか出ないので、それを知っていれば消せる。 */
export function cancelPending(db: Db, batteryId: string, pendingId: string): boolean {
  return (
    db
      .delete(pendingCharges)
      .where(and(eq(pendingCharges.id, pendingId), eq(pendingCharges.batteryId, batteryId)))
      .run().changes > 0
  );
}

/** 持ち主の確定待ちの記録(古い順)。 */
export function listPending(db: Db, userId: string) {
  return db
    .select({
      id: pendingCharges.id,
      scannedAt: pendingCharges.scannedAt,
      batteryId: batteries.id,
      name: batteries.name,
    })
    .from(pendingCharges)
    .innerJoin(batteries, eq(batteries.id, pendingCharges.batteryId))
    .where(eq(batteries.userId, userId))
    .orderBy(pendingCharges.scannedAt)
    .all();
}

/** 自分のバッテリーの仮の記録のうち、ids にあるもの。 */
function ownPending(db: Db, userId: string, ids: string[]) {
  return listPending(db, userId).filter((p) => ids.includes(p.id));
}

/** 確定する。読んだ日時で充電の記録にする。 */
export function confirmPending(db: Db, userId: string, ids: string[]): number {
  return db.transaction(() => {
    const rows = ownPending(db, userId, ids);
    for (const p of rows) addCharge(db, userId, p.batteryId, p.scannedAt);
    if (rows.length > 0)
      db.delete(pendingCharges)
        .where(
          inArray(
            pendingCharges.id,
            rows.map((p) => p.id),
          ),
        )
        .run();
    return rows.length;
  });
}

/** 破棄する。 */
export function discardPending(db: Db, userId: string, ids: string[]): number {
  const rows = ownPending(db, userId, ids);
  if (rows.length === 0) return 0;
  return db
    .delete(pendingCharges)
    .where(
      inArray(
        pendingCharges.id,
        rows.map((p) => p.id),
      ),
    )
    .run().changes;
}
