/**
 * 対応機器の書き方: 「α7 IV, α7C」「α7 IV、α7C」「α7 IV / α7C」のように , 、 / で区切って複数書ける。
 * 区切り文字を名前に含めたいときは前に \ を付ける(「Ozmo\/360」で「Ozmo/360」、\ 自体は「\\」)。
 * 保存するときは「 / 」区切りにそろえ、名前の中の区切り文字と \ はエスケープしておく。
 */

const SEPARATORS = new Set([",", "、", "/"]);

/** 区切りで分ける。完成した部分(エスケープを外して前後の空白を除いたもの)と、最後の区切りより後ろの生の文字列を返す。 */
function scan(text: string): { done: string[]; rest: string } {
  const done: string[] = [];
  let current = "";
  let restStart = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\" && i + 1 < text.length) {
      current += text[++i];
    } else if (SEPARATORS.has(c)) {
      done.push(current.trim());
      current = "";
      restStart = i + 1;
    } else {
      current += c;
    }
  }
  return { done: done.filter(Boolean), rest: text.slice(restStart) };
}

/** エスケープを外した値。末尾に1つだけ残った \ はそのまま文字として扱う。 */
function unescapeDevice(raw: string): string {
  return raw.replace(/\\(.)/g, "$1");
}

/** 名前の中の区切り文字と \ をエスケープする。 */
export function escapeDevice(name: string): string {
  return name.replace(/[\\,、/]/g, "\\$&");
}

/** 対応機器の欄を機器ごとに分ける(重複と空は除く)。 */
export function splitDevices(device: string): string[] {
  const { done, rest } = scan(device);
  return [...new Set([...done, unescapeDevice(rest).trim()].filter(Boolean))];
}

/** 機器の名前の並びを保存する形にする。 */
export function joinDevices(names: string[]): string {
  return names.map(escapeDevice).join(" / ");
}

/** 保存する形にそろえる(「α7 IV, α7C」→「α7 IV / α7C」)。 */
export function normalizeDevices(device: string): string {
  return joinDevices(splitDevices(device));
}

/**
 * 入力途中の文字列から、区切り文字(, 、 /)で確定した機器を取り出す。
 * 最後の区切りより後ろは入力途中として、エスケープも含めて生のまま rest に残す。
 */
export function takeDevices(text: string): { done: string[]; rest: string } {
  return scan(text);
}

/** 複製するときの名前。末尾の数字を1つ進め(1号 → 2号)、数字がなければ「 2」を付ける。 */
export function nextName(name: string): string {
  const m = name.match(/^(.*?)(\d+)(\D*)$/);
  if (!m) return `${name} 2`;
  const [, head, num, tail] = m;
  return `${head}${String(Number(num) + 1).padStart(num.length, "0")}${tail}`;
}
