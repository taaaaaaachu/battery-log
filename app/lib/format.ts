const DAY = 86_400_000;

/** 最終充電日の表示。30日以内は「今日」「3日前」など、それより前は日付。 */
export function relativeDate(ms: number | null, now = Date.now()): string {
  if (ms === null) return "未記録";
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const days = Math.ceil((startOfToday - ms) / DAY);
  if (days <= 0) return "今日";
  if (days === 1) return "昨日";
  return days < 30 ? `${days}日前` : new Date(ms).toLocaleDateString("ja-JP");
}

export const dateTime = (ms: number) =>
  new Date(ms).toLocaleString("ja-JP", { dateStyle: "medium", timeStyle: "short" });
