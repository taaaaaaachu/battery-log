import { expect, it } from "vitest";
import { nextName, normalizeDevices, splitDevices, takeDevices } from "./devices";

it("対応機器はカンマ・読点・スラッシュで分け、空と重複を除く", () => {
  expect(splitDevices("α7 IV, α7C、ZV-E1 / α7 IV,")).toEqual(["α7 IV", "α7C", "ZV-E1"]);
  expect(splitDevices("")).toEqual([]);
});

it("複製の名前は末尾の数字を進める", () => {
  expect(nextName("1号")).toBe("2号");
  expect(nextName("FZ100 #09")).toBe("FZ100 #10");
  expect(nextName("α7用 2")).toBe("α7用 3");
  expect(nextName("予備")).toBe("予備 2");
});

it("保存時は「 / 」区切りにそろえる", () => {
  expect(normalizeDevices("α7 IV,α7C、 ZV-E1 /")).toBe("α7 IV / α7C / ZV-E1");
  expect(normalizeDevices("  ")).toBe("");
});

it("区切り文字を打つと、その前までを確定した機器として取り出す", () => {
  expect(takeDevices("α7")).toEqual({ done: [], rest: "α7" });
  expect(takeDevices("α7 IV,")).toEqual({ done: ["α7 IV"], rest: "" });
  expect(takeDevices("α7 IV/α7C、ZV")).toEqual({ done: ["α7 IV", "α7C"], rest: "ZV" });
  expect(takeDevices(" , ")).toEqual({ done: [], rest: " " });
});
