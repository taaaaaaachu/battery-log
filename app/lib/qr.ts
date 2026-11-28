/** QR を画像にするときの、選べる大きさ(一辺のピクセル数)。 */
export const QR_SIZES = [256, 512, 1024, 2048] as const;

/**
 * px 四方の画像に modules 個のセルを描くときの1セルの大きさと余白。
 * にじまないよう1セルは整数ピクセルにし、余りは四辺に均等に配る。
 */
export function qrLayout(px: number, modules: number): { cell: number; offset: number } {
  const cell = Math.max(1, Math.floor(px / modules));
  return { cell, offset: Math.floor((px - cell * modules) / 2) };
}

/** 保存するファイル名。ファイル名に使えない文字は _ にする。 */
export function qrFileName(name: string, px: number): string {
  return `${name.replace(/[\\/:*?"<>|]/g, "_").trim() || "battery"}-qr-${px}.png`;
}

/** ラベル付きの画像の大きさ。幅は px のまま、ラベルがあれば下に px の 16% の帯を足す。 */
export function qrImageSize(px: number, hasLabel: boolean): { width: number; height: number; labelHeight: number } {
  const labelHeight = hasLabel ? Math.round(px * 0.16) : 0;
  return { width: px, height: px + labelHeight, labelHeight };
}
