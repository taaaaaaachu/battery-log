import { BatteryCharging } from "lucide-react";
import { Link } from "react-router";
import { DeviceTags } from "~/components/device-tags";
import { LifeBadge, LifeProgress } from "~/components/life-badge";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { useCharge } from "~/hooks/use-charge";
import { relativeDate } from "~/lib/format";
import type { BatterySummary } from "~/lib/server/batteries";
import { cn } from "~/lib/utils";

/** 一覧の1行。押すと詳細へ、右の「充電した」で1回記録する。 */
export function BatteryRow({ battery, isNext }: { battery: BatterySummary; isNext: boolean }) {
  const { charge, busy } = useCharge();
  return (
    <div className="flex items-center gap-3 py-3">
      <Link to={`/batteries/${battery.id}`} className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate font-medium">{battery.name}</span>
          {isNext && (
            <Badge variant="outline" className="border-sky-600 text-sky-700 dark:text-sky-400">
              次はこれ
            </Badge>
          )}
          <LifeBadge life={battery.life} />
        </div>
        <div className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground tabular-nums">{battery.count}</span>
          {battery.maxCycles && <span className="tabular-nums"> / {battery.maxCycles}</span>} 回 ・ 最終{" "}
          <span className={cn(battery.stale && "font-medium text-amber-700 dark:text-amber-400")}>
            {relativeDate(battery.lastChargedAt)}
            {battery.stale && `(${battery.staleDays}日以上充電していません)`}
          </span>
        </div>
        <DeviceTags device={battery.device} />
        <LifeProgress count={battery.count} maxCycles={battery.maxCycles} life={battery.life} />
      </Link>
      <Button disabled={busy} onClick={() => charge([battery.id], `${battery.name} の充電を記録しました`)}>
        <BatteryCharging /> 充電した
      </Button>
    </div>
  );
}

/** まとめて操作の選択中に出す行。行のどこを押しても選択を切り替える。 */
export function SelectableRow({
  battery,
  checked,
  onToggle,
}: {
  battery: BatterySummary;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-3">
      <Checkbox checked={checked} onCheckedChange={onToggle} aria-label={`${battery.name} を選ぶ`} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{battery.name}</div>
        <div className="text-sm text-muted-foreground">{battery.count} 回</div>
        <DeviceTags device={battery.device} className="mt-1" />
      </div>
    </label>
  );
}
