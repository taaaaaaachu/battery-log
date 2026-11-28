import { describe, expect, it } from "vitest";
import { isStale, type NextCandidate, pickNextByDevice } from "./life";

const STALE_DAYS = 60;

const DAY = 86_400_000;

it("最終充電(なければ登録日)から一定日数たったら長く充電していない扱い", () => {
  const now = 1000 * DAY;
  expect(isStale(now - (STALE_DAYS - 1) * DAY, 0, STALE_DAYS, now)).toBe(false);
  expect(isStale(now - STALE_DAYS * DAY, 0, STALE_DAYS, now)).toBe(true);
  expect(isStale(null, now - 10 * DAY, STALE_DAYS, now)).toBe(false);
  expect(isStale(null, now - STALE_DAYS * DAY, STALE_DAYS, now)).toBe(true);
  // 0 日は「知らせない」。
  expect(isStale(0, 0, 0, now)).toBe(false);
});

describe("pickNextByDevice", () => {
  const b = (o: Partial<NextCandidate> & { id: string }): NextCandidate => ({
    model: "M",
    device: "α7",
    count: 0,
    maxCycles: null,
    lastChargedAt: null,
    ...o,
  });
  const pick = (list: NextCandidate[]) => Object.fromEntries(pickNextByDevice(list));

  it("型番が違っても同じ機器なら一緒に比べる。1本だけのまとまりは選ばない", () => {
    expect(pick([b({ id: "a", model: "純正", count: 5 }), b({ id: "b", model: "互換", count: 3 })])).toEqual({
      b: ["α7"],
    });
    expect(pick([b({ id: "a" })])).toEqual({});
  });

  it("寿命の目安に対する割合で比べる(100回と200回なら1:2で使う)", () => {
    // 割合 1/100 と 1/200 → 200 回の方
    expect(pick([b({ id: "s", count: 1, maxCycles: 100 }), b({ id: "l", count: 1, maxCycles: 200 })])).toEqual({
      l: ["α7"],
    });
    // 50/100 と 100/200 は同じ割合 → 最後の充電が古い方
    expect(
      pick([
        b({ id: "s", count: 50, maxCycles: 100, lastChargedAt: 5 }),
        b({ id: "l", count: 100, maxCycles: 200, lastChargedAt: 3 }),
      ]),
    ).toEqual({ l: ["α7"] });
  });

  it("目安がないものは、目安があるものの中央値とみなす。全部ないなら回数で比べ、同数なら未記録が先", () => {
    // 100・300 の中央値 200 → 未設定の n は 30/200 = 0.15、a は 20/100 = 0.2、c は 60/300 = 0.2
    const withMedian = [
      b({ id: "a", count: 20, maxCycles: 100 }),
      b({ id: "c", count: 60, maxCycles: 300 }),
      b({ id: "n", count: 30 }),
    ];
    expect(pick(withMedian)).toEqual({ n: ["α7"] });
    expect(
      pick([b({ id: "a", count: 3, lastChargedAt: 1 }), b({ id: "b", count: 3 }), b({ id: "c", count: 4 })]),
    ).toEqual({
      b: ["α7"],
    });
  });

  it("機器ごとに選び、1本が複数の機器で選ばれることもある。対応機器が空なら型番ごと", () => {
    const result = pick([
      b({ id: "both", device: "α7 / α7C", count: 0 }),
      b({ id: "x", device: "α7", count: 2 }),
      b({ id: "y", device: "α7C", count: 1 }),
      b({ id: "p", device: "", model: "NP-W", count: 4 }),
      b({ id: "q", device: "", model: "NP-W", count: 2 }),
      b({ id: "lonely", device: "", model: "", count: 0 }),
    ]);
    expect(result).toEqual({ both: ["α7", "α7C"], q: [""] });
  });
});
