import { useEffect } from "react";
import { Link, useFetcher } from "react-router";
import { toast } from "sonner";
import { BatteryCharging, Plus } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { LifeBadge, LifeProgress } from "~/components/life-badge";
import { addCharge, deleteCharge, listBatteryGroups, listDevices, type BatterySummary } from "~/lib/server/batteries";
import { cn } from "~/lib/utils";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import { relativeDate } from "~/lib/format";
import type { Route } from "./+types/home";

export const meta = () => [{ title: "Battery Log" }];

export function loader({ request, context }: Route.LoaderArgs) {
  const userId = currentUser(context).id;
  const db = getDb();
  const devices = listDevices(db, userId);
  // 消した機器が URL に残っていたら絞り込まない。
  const device = new URL(request.url).searchParams.get("device");
  const selected = device && devices.includes(device) ? device : null;
  return { groups: listBatteryGroups(db, userId, selected ?? undefined), devices, selected };
}

/** 対応機器で絞り込むチップ。 */
function DeviceFilter({ devices, selected }: { devices: string[]; selected: string | null }) {
  if (devices.length === 0) return null;
  const chip = (label: string, to: string, active: boolean) => (
    <Link
      key={label}
      to={to}
      replace
      preventScrollReset
      aria-current={active ? "true" : undefined}
      className={cn(
        "shrink-0 rounded-full border px-3 py-1 text-sm transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="対応機器で絞り込む" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {chip("すべて", "/", selected === null)}
      {devices.map((d) => chip(d, `/?device=${encodeURIComponent(d)}`, d === selected))}
    </nav>
  );
}

export async function action({ request, context }: Route.ActionArgs) {
  const user = currentUser(context);
  const form = await request.formData();
  const db = getDb();
  if (form.get("intent") === "charge") {
    const chargeId = addCharge(db, user.id, String(form.get("batteryId")));
    if (!chargeId) throw new Response("バッテリーが見つかりません。", { status: 404 });
    return { chargeId };
  }
  if (form.get("intent") === "undo") {
    deleteCharge(db, user.id, String(form.get("chargeId")));
    return null;
  }
  throw new Response("不明な操作です。", { status: 400 });
}

function BatteryRow({ battery, onUndo }: { battery: BatterySummary; onUndo: (chargeId: string) => void }) {
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== "idle";

  useEffect(() => {
    const chargeId = fetcher.data?.chargeId;
    if (chargeId) {
      toast.success(`${battery.name} の充電を記録しました`, { action: { label: "取り消す", onClick: () => onUndo(chargeId) } });
    }
  }, [fetcher.data]);

  return (
    <div className="flex items-center gap-3 py-3">
      <Link to={`/batteries/${battery.id}`} className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{battery.name}</span>
          <LifeBadge life={battery.life} />
        </div>
        <div className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground tabular-nums">{battery.count}</span>
          {battery.maxCycles && <span className="tabular-nums"> / {battery.maxCycles}</span>} 回 ・ 最終 {relativeDate(battery.lastChargedAt)}
          {battery.device && ` ・ ${battery.device}`}
        </div>
        <LifeProgress count={battery.count} maxCycles={battery.maxCycles} life={battery.life} />
      </Link>
      <fetcher.Form method="post">
        <input type="hidden" name="intent" value="charge" />
        <input type="hidden" name="batteryId" value={battery.id} />
        <Button type="submit" disabled={busy}>
          <BatteryCharging /> 充電した
        </Button>
      </fetcher.Form>
    </div>
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { groups, devices, selected } = loaderData;
  const undo = useFetcher();
  const onUndo = (chargeId: string) => undo.submit({ intent: "undo", chargeId }, { method: "post" });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">バッテリー</h1>
        <Button asChild variant="outline" size="sm">
          <Link to="/batteries/new">
            <Plus /> 追加
          </Link>
        </Button>
      </div>

      <DeviceFilter devices={devices} selected={selected} />

      {groups.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            {selected ? `${selected} に対応するバッテリーはありません。` : "まだバッテリーがありません。「追加」から登録してください。"}
          </CardContent>
        </Card>
      )}

      {groups.map((g) => (
        <Card key={g.model} className="gap-0">
          <CardHeader>
            <CardTitle className="text-base">{g.model || "型番なし"}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {g.batteries.map((b) => (
              <BatteryRow key={b.id} battery={b} onUndo={onUndo} />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
