import { beforeEach, describe, expect, it } from "vitest";
import { lifeLevel } from "../life";
import {
  addCharge,
  addCharges,
  type BatteryInput,
  bulkUpdateBatteries,
  commonValues,
  createBattery,
  deleteBattery,
  deleteCharge,
  getBatteries,
  getBattery,
  listArchived,
  listBatteryGroups,
  listDevices,
  mixedValueTexts,
  parseBatteryForm,
  setArchived,
  updateBattery,
} from "./batteries";
import type { Db } from "./db";
import { users } from "./db/schema";
import { createTestDb } from "./db/test-db";

let db: Db;
const input = (o: Partial<BatteryInput> = {}): BatteryInput => ({
  name: "1号",
  model: "NP-FZ100",
  device: "α7IV",
  purchasedOn: null,
  note: "",
  maxCycles: null,
  initialCount: 0,
  staleDays: 60,
  ...o,
});

beforeEach(() => {
  db = createTestDb();
  for (const id of ["alice", "bob"])
    db.insert(users).values({ id, username: id, passwordHash: "x", createdAt: 0 }).run();
});

describe("lifeLevel", () => {
  it("目安の 80% から warn、100% から over", () => {
    expect(lifeLevel(399, 500)).toBe("ok");
    expect(lifeLevel(400, 500)).toBe("warn");
    expect(lifeLevel(499, 500)).toBe("warn");
    expect(lifeLevel(500, 500)).toBe("over");
    expect(lifeLevel(999, null)).toBe("none");
  });
});

describe("充電回数", () => {
  it("回数は これまでの回数 + 記録数、最終充電日時は最新の記録", () => {
    const id = createBattery(db, "alice", input({ initialCount: 10, maxCycles: 12 }));
    addCharge(db, "alice", id, 1000);
    const last = addCharge(db, "alice", id, 2000)!;
    let b = getBattery(db, "alice", id)!;
    expect(b.battery).toMatchObject({ count: 12, lastChargedAt: 2000, life: "over" });
    expect(b.history.map((h) => h.chargedAt)).toEqual([2000, 1000]);

    expect(deleteCharge(db, "alice", last)).toBe(true);
    b = getBattery(db, "alice", id)!;
    expect(b.battery).toMatchObject({ count: 11, lastChargedAt: 1000, life: "warn" });
  });

  it("型番ごとにまとめ、型番なしは最後", () => {
    createBattery(db, "alice", input({ model: "", name: "A" }));
    createBattery(db, "alice", input({ model: "NP-W235", name: "B" }));
    createBattery(db, "alice", input({ model: "NP-FZ100", name: "C" }));
    expect(listBatteryGroups(db, "alice").map((g) => g.model)).toEqual(["NP-FZ100", "NP-W235", ""]);
  });

  it("次に使う1本は型番をまたいで対応機器ごとに選び、絞り込んでも変わらない。アーカイブは対象外", () => {
    const used = createBattery(db, "alice", input({ name: "純正", model: "NP-FZ100", device: "α7IV" }));
    createBattery(db, "alice", input({ name: "互換", model: "互換FZ", device: "α7IV" }));
    const archived = createBattery(db, "alice", input({ name: "引退", model: "互換FZ", device: "α7IV" }));
    setArchived(db, "alice", archived, true);
    addCharge(db, "alice", used);
    const nextFor = (device?: string) =>
      Object.fromEntries(
        listBatteryGroups(db, "alice", device).flatMap((g) => g.batteries.map((b) => [b.name, b.nextFor])),
      );
    expect(nextFor()).toEqual({ 純正: [], 互換: ["α7IV"] });
    expect(nextFor("α7IV")).toEqual({ 純正: [], 互換: ["α7IV"] });
  });
});

describe("対応機器での絞り込み", () => {
  it("複数書いた機器のどれでも引っかかり、選択肢は機器ごとに出る", () => {
    createBattery(db, "alice", input({ name: "A", device: "α7 IV, α7C" }));
    createBattery(db, "alice", input({ name: "B", model: "NP-W235", device: "X-T5" }));
    createBattery(db, "bob", input({ name: "C", device: "EOS R5" }));
    expect(listDevices(db, "alice")).toEqual(["X-T5", "α7 IV", "α7C"]);
    const names = (device?: string) =>
      listBatteryGroups(db, "alice", device).flatMap((g) => g.batteries.map((b) => b.name));
    expect(names("α7C")).toEqual(["A"]);
    expect(names("X-T5")).toEqual(["B"]);
    expect(names()).toEqual(["A", "B"]);
  });
});

describe("一括編集", () => {
  const form = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };

  it("全部同じ項目だけを共通値として出し、名前は対象にしない", () => {
    const a = createBattery(db, "alice", input({ name: "1号", maxCycles: 500, note: "純正" }));
    const b = createBattery(db, "alice", input({ name: "2号", maxCycles: 500, note: "互換" }));
    const common = commonValues(getBatteries(db, "alice", [a, b]));
    expect(common).toEqual({
      model: "NP-FZ100",
      device: "α7IV",
      purchasedOn: null,
      maxCycles: 500,
      initialCount: 0,
      staleDays: 60,
    });
  });

  it("ばらばらの項目は値を重複なしで並べ、空は「なし」と出す", () => {
    const rows = [
      input({ note: "純正", maxCycles: 500 }),
      input({ note: "", maxCycles: null }),
      input({ note: "純正", maxCycles: 500 }),
    ];
    expect(mixedValueTexts(rows)).toEqual({ note: "純正 | なし", maxCycles: "500 | なし" });
    expect(mixedValueTexts([input({ device: "Ozmo\\/360 / X" }), input({ device: "" })]).device).toBe(
      "Ozmo/360 / X | なし",
    );
  });

  it("共通の項目だけ書き換え、ばらばらの項目は送られても変えない", () => {
    const a = createBattery(db, "alice", input({ name: "1号", note: "純正" }));
    const b = createBattery(db, "alice", input({ name: "2号", note: "互換" }));
    expect(
      bulkUpdateBatteries(db, "alice", [a, b], form({ device: "α7C", maxCycles: "400", note: "上書き", name: "x" })),
    ).toEqual({ updated: 2 });
    expect(getBattery(db, "alice", a)!.battery).toMatchObject({
      name: "1号",
      device: "α7C",
      maxCycles: 400,
      note: "純正",
    });
    expect(getBattery(db, "alice", b)!.battery).toMatchObject({
      name: "2号",
      device: "α7C",
      maxCycles: 400,
      note: "互換",
    });
  });

  it("送られなかった項目はそのまま。不正な値は全体を止める。他人のバッテリーは含めない", () => {
    const a = createBattery(db, "alice", input({ maxCycles: 500 }));
    const c = createBattery(db, "bob", input({ maxCycles: 500 }));
    expect(bulkUpdateBatteries(db, "alice", [a, c], form({ device: "Z" }))).toEqual({ updated: 1 });
    expect(getBattery(db, "alice", a)!.battery).toMatchObject({ device: "Z", maxCycles: 500 });
    expect(getBattery(db, "bob", c)!.battery).toMatchObject({ device: "α7IV" });
    expect(typeof bulkUpdateBatteries(db, "alice", [a], form({ maxCycles: "-1" }))).toBe("string");
    expect(bulkUpdateBatteries(db, "bob", [a], form({ device: "乗っ取り" }))).toBe("バッテリーが見つかりません。");
  });
});

describe("ユーザーごとの分離", () => {
  it("他人のバッテリーと充電記録は見えず、変更も記録もできない", () => {
    const id = createBattery(db, "alice", input());
    const charge = addCharge(db, "alice", id)!;
    expect(listBatteryGroups(db, "bob")).toEqual([]);
    expect(getBattery(db, "bob", id)).toBeNull();
    expect(addCharge(db, "bob", id)).toBeNull();
    expect(deleteCharge(db, "bob", charge)).toBe(false);
    expect(updateBattery(db, "bob", id, input({ name: "乗っ取り" }))).toBe(false);
    expect(deleteBattery(db, "bob", id)).toBe(false);
    expect(getBattery(db, "alice", id)!.battery).toMatchObject({ name: "1号", count: 1 });
  });
});

describe("parseBatteryForm", () => {
  const form = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };

  it("空欄は null / 0 にする", () => {
    expect(parseBatteryForm(form({ name: " 1号 ", maxCycles: "", initialCount: "", staleDays: "" }))).toEqual(
      input({ name: "1号", model: "", device: "", maxCycles: null, staleDays: 0 }),
    );
  });

  it("名前なし・不正な数値や日付を拒否する", () => {
    expect(typeof parseBatteryForm(form({ name: "" }))).toBe("string");
    expect(typeof parseBatteryForm(form({ name: "a", maxCycles: "0" }))).toBe("string");
    expect(typeof parseBatteryForm(form({ name: "a", initialCount: "1.5" }))).toBe("string");
    expect(typeof parseBatteryForm(form({ name: "a", purchasedOn: "2026/1/1" }))).toBe("string");
  });
});

describe("まとめて充電", () => {
  it("選んだ自分のバッテリーにだけ同じ日時で記録する", () => {
    const a = createBattery(db, "alice", input({ name: "1号" }));
    const b = createBattery(db, "alice", input({ name: "2号" }));
    const c = createBattery(db, "bob", input({ name: "他人" }));
    const ids = addCharges(db, "alice", [a, b, c], 5000);
    expect(ids).toHaveLength(2);
    expect(getBattery(db, "alice", a)!.battery).toMatchObject({ count: 1, lastChargedAt: 5000 });
    expect(getBattery(db, "alice", b)!.battery).toMatchObject({ count: 1, lastChargedAt: 5000 });
    expect(getBattery(db, "bob", c)!.battery.count).toBe(0);
  });
});

describe("アーカイブ", () => {
  it("一覧・機器の選択肢・ラベルの全件から外れ、アーカイブの一覧に出る。戻せる。他人のものは触れない", () => {
    const a = createBattery(db, "alice", input({ name: "現役", device: "α7C" }));
    const b = createBattery(db, "alice", input({ name: "引退", device: "旧機" }));
    expect(setArchived(db, "bob", b, true)).toBe(false);
    expect(setArchived(db, "alice", b, true)).toBe(true);
    expect(listBatteryGroups(db, "alice").flatMap((g) => g.batteries.map((x) => x.name))).toEqual(["現役"]);
    expect(listDevices(db, "alice")).toEqual(["α7C"]);
    expect(getBatteries(db, "alice", []).map((x) => x.id)).toEqual([a]);
    expect(listArchived(db, "alice").map((x) => x.name)).toEqual(["引退"]);
    // 履歴は残り、詳細は見られる。
    expect(getBattery(db, "alice", b)).not.toBeNull();
    setArchived(db, "alice", b, false);
    expect(listArchived(db, "alice")).toEqual([]);
    expect(listBatteryGroups(db, "alice").flatMap((g) => g.batteries)).toHaveLength(2);
  });
});

describe("長く充電していない警告", () => {
  it("バッテリーごとの日数で判定し、0 なら知らせない", () => {
    const day = 86_400_000;
    const longAgo = Date.now() - 40 * day;
    const short = createBattery(db, "alice", input({ name: "30日", staleDays: 30 }));
    const long = createBattery(db, "alice", input({ name: "60日", staleDays: 60 }));
    const off = createBattery(db, "alice", input({ name: "なし", staleDays: 0 }));
    for (const id of [short, long, off]) addCharge(db, "alice", id, longAgo);
    expect(getBattery(db, "alice", short)!.battery.stale).toBe(true);
    expect(getBattery(db, "alice", long)!.battery.stale).toBe(false);
    expect(getBattery(db, "alice", off)!.battery.stale).toBe(false);
  });
});
