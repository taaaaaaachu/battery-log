import { Badge } from "~/components/ui/badge";
import { Progress } from "~/components/ui/progress";
import { cn } from "~/lib/utils";
import type { LifeLevel } from "~/lib/life";

const LABEL: Record<Exclude<LifeLevel, "none">, string> = { ok: "良好", warn: "そろそろ交換", over: "寿命超過" };
const COLOR: Record<Exclude<LifeLevel, "none">, string> = {
  ok: "bg-emerald-600 text-white",
  warn: "bg-amber-500 text-white",
  over: "bg-red-600 text-white",
};

export function LifeBadge({ life }: { life: LifeLevel }) {
  if (life === "none") return null;
  return <Badge className={COLOR[life]}>{LABEL[life]}</Badge>;
}

/** 寿命の目安に対する進み具合。目安がなければ出さない。 */
export function LifeProgress({ count, maxCycles, life }: { count: number; maxCycles: number | null; life: LifeLevel }) {
  if (!maxCycles) return null;
  return (
    <Progress
      value={Math.min(100, (count / maxCycles) * 100)}
      className={cn("h-1.5", life === "warn" && "[&>*]:bg-amber-500", life === "over" && "[&>*]:bg-red-600")}
      aria-label={`寿命の目安 ${maxCycles} 回のうち ${count} 回`}
    />
  );
}
