import { expect, it } from "vitest";
import { isStale, pickNext } from "./life";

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

it("次に使う1本は回数が少ないもの、同数なら最終充電が古いもの(未記録が最優先)", () => {
  const b = (id: string, count: number, lastChargedAt: number | null) => ({ id, count, lastChargedAt });
  expect(pickNext([b("a", 5, 100)])).toBeNull();
  expect(pickNext([b("a", 5, 100), b("b", 3, 900)])).toBe("b");
  expect(pickNext([b("a", 3, 500), b("b", 3, 100), b("c", 4, 0)])).toBe("b");
  expect(pickNext([b("a", 3, 100), b("b", 3, null)])).toBe("b");
});
