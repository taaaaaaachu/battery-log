import { expect, it } from "vitest";
import { relativeDate } from "./format";

it("暦日で数える(昨夜の充電は今朝見ると「昨日」)", () => {
  const now = new Date(2026, 10, 28, 8, 0).getTime();
  expect(relativeDate(null, now)).toBe("未記録");
  expect(relativeDate(new Date(2026, 10, 28, 0, 5).getTime(), now)).toBe("今日");
  expect(relativeDate(new Date(2026, 10, 27, 23, 0).getTime(), now)).toBe("昨日");
  expect(relativeDate(new Date(2026, 10, 25, 12, 0).getTime(), now)).toBe("3日前");
  expect(relativeDate(new Date(2026, 9, 1).getTime(), now)).toBe("2026/10/1");
});
