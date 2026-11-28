/** 対応機器の欄を機器ごとに分ける。「α7 IV, α7C」「α7 IV、α7C」「α7 IV / α7C」のように複数書ける。 */
export function splitDevices(device: string): string[] {
  return [...new Set(device.split(/[,、/]/).map((d) => d.trim()).filter(Boolean))];
}

/** 複製するときの名前。末尾の数字を1つ進め(1号 → 2号)、数字がなければ「 2」を付ける。 */
export function nextName(name: string): string {
  const m = name.match(/^(.*?)(\d+)(\D*)$/);
  if (!m) return `${name} 2`;
  const [, head, num, tail] = m;
  return `${head}${String(Number(num) + 1).padStart(num.length, "0")}${tail}`;
}

/** 保存する形にそろえる(「α7 IV, α7C」→「α7 IV / α7C」)。 */
export function normalizeDevices(device: string): string {
  return splitDevices(device).join(" / ");
}

/**
 * 入力途中の文字列から、区切り文字(, 、 /)で確定した機器を取り出す。
 * 最後の区切りより後ろは入力途中として rest に残す。
 */
export function takeDevices(text: string): { done: string[]; rest: string } {
  const parts = text.split(/[,、/]/);
  const rest = parts.pop() ?? "";
  return { done: parts.map((p) => p.trim()).filter(Boolean), rest };
}
