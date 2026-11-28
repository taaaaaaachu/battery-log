import { expect, it } from "vitest";
import { safeNext } from "./safe-next";

it("サイト内のパスだけを戻り先にする", () => {
  expect(safeNext("/q/abc")).toBe("/q/abc");
  expect(safeNext("/batteries/1?x=1")).toBe("/batteries/1?x=1");
  for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)"]) {
    expect(safeNext(bad)).toBe("/");
  }
});
