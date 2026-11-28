import { expect, it } from "vitest";
import { joinDevices, nextName, normalizeDevices, splitDevices, takeDevices } from "./devices";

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

// 入力どおりに読めるよう、\ を含む文字列は String.raw で書く。
const r = String.raw;

it("\\ を付けた区切り文字は名前の一部になる", () => {
  expect(splitDevices(r`Ozmo\/360, α7\、改 / C:\\`)).toEqual(["Ozmo/360", "α7、改", "C:\\"]);
  // 末尾に1つだけ残った \ は文字として扱う。
  expect(splitDevices("abc\\")).toEqual(["abc\\"]);
});

it("保存時は名前の中の区切り文字と \\ をエスケープし、読み直すと元に戻る", () => {
  const saved = normalizeDevices(r`Ozmo\/360, α7\,C / a\\b`);
  expect(saved).toBe(r`Ozmo\/360 / α7\,C / a\\b`);
  expect(splitDevices(saved)).toEqual(["Ozmo/360", "α7,C", r`a\b`]);
  expect(joinDevices(["x/y", "z"])).toBe(r`x\/y / z`);
});

it("入力途中のエスケープは確定させず、そのまま残す", () => {
  expect(takeDevices("Ozmo\\")).toEqual({ done: [], rest: "Ozmo\\" });
  expect(takeDevices(r`Ozmo\/`)).toEqual({ done: [], rest: r`Ozmo\/` });
  expect(takeDevices(r`Ozmo\/360,α7`)).toEqual({ done: ["Ozmo/360"], rest: "α7" });
});
