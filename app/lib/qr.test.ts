import { expect, it } from "vitest";
import { qrFileName, qrImageSize, qrLayout } from "./qr";

it("セルは整数ピクセルにし、余りを四辺に均等に配る", () => {
  expect(qrLayout(256, 37)).toEqual({ cell: 6, offset: 17 }); // 6*37=222, 余り34
  expect(qrLayout(1024, 37)).toEqual({ cell: 27, offset: 12 });
  expect(qrLayout(20, 37)).toEqual({ cell: 1, offset: -9 }); // 小さすぎても1ピクセルは確保する
});

it("ファイル名に使えない文字を置き換える", () => {
  expect(qrFileName("DJI バッテリー 2", 512)).toBe("DJI バッテリー 2-qr-512.png");
  expect(qrFileName('a/b:c*"d', 256)).toBe("a_b_c__d-qr-256.png");
  expect(qrFileName("  ", 256)).toBe("battery-qr-256.png");
});

it("ラベルがあれば下に帯を足し、なければ正方形のまま", () => {
  expect(qrImageSize(512, true)).toEqual({ width: 512, height: 594, labelHeight: 82 });
  expect(qrImageSize(512, false)).toEqual({ width: 512, height: 512, labelHeight: 0 });
});
