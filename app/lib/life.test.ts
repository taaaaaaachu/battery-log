import { expect, it } from "vitest";
import { isStale, pickNext, STALE_DAYS } from "./life";

const DAY = 86_400_000;

it("最終充電(なければ登録日)から一定日数たったら長く充電していない扱い", () => {
  const now = 1000 * DAY;
  expect(isStale(now - (STALE_DAYS - 1) * DAY, 0, now)).toBe(false);
  expect(isStale(now - STALE_DAYS * DAY, 0, now)).toBe(true);
  expect(isStale(null, now - 10 * DAY, now)).toBe(false);
  expect(isStale(null, now - STALE_DAYS * DAY, now)).toBe(true);
});

it("次に使う1本は回数が少ないもの、同数なら最終充電が古いもの(未記録が最優先)", () => {
  const b = (id: string, count: number, lastChargedAt: number | null) => ({ id, count, lastChargedAt });
  expect(pickNext([b("a", 5, 100)])).toBeNull();
  expect(pickNext([b("a", 5, 100), b("b", 3, 900)])).toBe("b");
  expect(pickNext([b("a", 3, 500), b("b", 3, 100), b("c", 4, 0)])).toBe("b");
  expect(pickNext([b("a", 3, 100), b("b", 3, null)])).toBe("b");
});
