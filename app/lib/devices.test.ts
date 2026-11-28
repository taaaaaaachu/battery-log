import { expect, it } from "vitest";
import { nextName, splitDevices } from "./devices";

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
