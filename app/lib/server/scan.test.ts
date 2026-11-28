import { beforeEach, describe, expect, it } from "vitest";
import { createBattery, getBattery, regenerateQrToken, setQrEnabled } from "./batteries";
import type { Db } from "./db";
import { users } from "./db/schema";
import { createTestDb } from "./db/test-db";
import { cancelPending, confirmPending, discardPending, listPending, recordScan, SCAN_WINDOW_MS } from "./scan";

let db: Db;
let battery: string;
let token: string;
const base = { model: "", device: "", purchasedOn: null, note: "", maxCycles: null, initialCount: 0, staleDays: 60 };
const T = 1_000_000_000_000;

beforeEach(() => {
  db = createTestDb();
  for (const id of ["alice", "bob"])
    db.insert(users).values({ id, username: id, passwordHash: "x", createdAt: 0 }).run();
  battery = createBattery(db, "alice", { ...base, name: "1号" });
  token = getBattery(db, "alice", battery)!.battery.qrToken;
});

describe("recordScan", () => {
  it("持ち主がログイン中ならすぐ記録し、未ログインや別の人なら仮の記録にする", () => {
    expect(recordScan(db, "alice", token, T).kind).toBe("charged");
    expect(recordScan(db, null, token, T + SCAN_WINDOW_MS).kind).toBe("pending");
    expect(recordScan(db, "bob", token, T + 2 * SCAN_WINDOW_MS).kind).toBe("pending");
    expect(getBattery(db, "alice", battery)!.battery.count).toBe(1);
    expect(listPending(db, "alice")).toHaveLength(2);
    expect(listPending(db, "bob")).toHaveLength(0);
  });

  it("短い間に続けて読まれたら2回目以降は無視し、間が空けばまた記録する", () => {
    expect(recordScan(db, null, token, T).kind).toBe("pending");
    expect(recordScan(db, null, token, T + SCAN_WINDOW_MS - 1).kind).toBe("ignored");
    expect(recordScan(db, "alice", token, T + 1000).kind).toBe("ignored");
    expect(recordScan(db, null, token, T + SCAN_WINDOW_MS).kind).toBe("pending");
    expect(listPending(db, "alice").map((p) => p.scannedAt)).toEqual([T, T + SCAN_WINDOW_MS]);
  });

  it("QR を止めていると誰が読んでも記録しない。他人は止められない。再開すれば記録する", () => {
    expect(setQrEnabled(db, "bob", battery, false)).toBe(false);
    expect(setQrEnabled(db, "alice", battery, false)).toBe(true);
    expect(recordScan(db, null, token, T)).toEqual({ kind: "disabled" });
    expect(recordScan(db, "alice", token, T)).toEqual({ kind: "disabled" });
    expect(listPending(db, "alice")).toEqual([]);
    setQrEnabled(db, "alice", battery, true);
    expect(recordScan(db, null, token, T).kind).toBe("pending");
  });

  it("作り直すと古い QR は not_found になり、新しい QR で記録できる。他人は作り直せない", () => {
    expect(regenerateQrToken(db, "bob", battery)).toBe(false);
    expect(regenerateQrToken(db, "alice", battery)).toBe(true);
    const fresh = getBattery(db, "alice", battery)!.battery.qrToken;
    expect(fresh).not.toBe(token);
    expect(recordScan(db, null, token, T)).toEqual({ kind: "not_found" });
    expect(recordScan(db, null, fresh, T).kind).toBe("pending");
  });

  it("バッテリーの id では読めない(トークンだけ)", () => {
    expect(recordScan(db, null, battery, T)).toEqual({ kind: "not_found" });
  });

  it("ない id は not_found", () => {
    expect(recordScan(db, null, "nope", T)).toEqual({ kind: "not_found" });
  });
});

describe("確定・破棄", () => {
  it("確定すると読んだ日時で充電の記録になり、破棄すると消える。他人の仮の記録は触れない", () => {
    const p1 = recordScan(db, null, token, T);
    const p2 = recordScan(db, null, token, T + SCAN_WINDOW_MS);
    if (p1.kind !== "pending" || p2.kind !== "pending") throw new Error();
    expect(confirmPending(db, "bob", [p1.pendingId])).toBe(0);
    expect(confirmPending(db, "alice", [p1.pendingId])).toBe(1);
    expect(getBattery(db, "alice", battery)!.battery).toMatchObject({ count: 1, lastChargedAt: T });
    expect(discardPending(db, "bob", [p2.pendingId])).toBe(0);
    expect(discardPending(db, "alice", [p2.pendingId])).toBe(1);
    expect(listPending(db, "alice")).toEqual([]);
  });

  it("読んだ人はその場で取り消せる(バッテリーと id が合うときだけ)", () => {
    const p = recordScan(db, null, token, T);
    if (p.kind !== "pending") throw new Error();
    expect(cancelPending(db, "other", p.pendingId)).toBe(false);
    expect(cancelPending(db, battery, p.pendingId)).toBe(true);
    expect(listPending(db, "alice")).toEqual([]);
  });
});
