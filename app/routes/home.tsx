import { useEffect, useState } from "react";
import { Link, useFetcher } from "react-router";
import { toast } from "sonner";
import { Archive, BatteryCharging, ListChecks, Pencil, Plus, QrCode, X } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { LifeBadge, LifeProgress } from "~/components/life-badge";
import { addCharge, addCharges, deleteCharge, getStaleDays, listArchived, listBatteryGroups, listDevices, type BatterySummary } from "~/lib/server/batteries";
import { cn } from "~/lib/utils";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import { dateTime, relativeDate } from "~/lib/format";
import { confirmPending, discardPending, listPending } from "~/lib/server/scan";
import { Badge } from "~/components/ui/badge";
import { splitDevices } from "~/lib/devices";
import type { Route } from "./+types/home";

export const meta = () => [{ title: "Battery Log" }];

export function loader({ request, context }: Route.LoaderArgs) {
  const userId = currentUser(context).id;
  const db = getDb();
  const devices = listDevices(db, userId);
  // 消した機器が URL に残っていたら絞り込まない。
  const device = new URL(request.url).searchParams.get("device");
  const selected = device && devices.includes(device) ? device : null;
  return { groups: listBatteryGroups(db, userId, selected ?? undefined), devices, selected, staleDays: getStaleDays(db, userId), archivedCount: listArchived(db, userId).length, pending: listPending(db, userId) };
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
  if (form.get("intent") === "charge-many") {
    return { chargeIds: addCharges(db, user.id, form.getAll("batteryId").map(String)) };
  }
  if (form.get("intent") === "pending-confirm" || form.get("intent") === "pending-discard") {
    const ids = form.getAll("pendingId").map(String);
    if (form.get("intent") === "pending-confirm") confirmPending(db, user.id, ids);
    else discardPending(db, user.id, ids);
    return null;
  }
  if (form.get("intent") === "undo") {
    // まとめて充電の取り消しでは chargeId が複数来る。
    for (const id of form.getAll("chargeId")) deleteCharge(db, user.id, String(id));
    return null;
  }
  throw new Response("不明な操作です。", { status: 400 });
}

/** まとめて編集の選択中に出す行。行のどこを押しても選択を切り替える。 */
function SelectableRow({ battery, checked, onToggle }: { battery: BatterySummary; checked: boolean; onToggle: () => void }) {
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

/** 対応機器を1つずつ灰色の楕円のタグで並べる。 */
function DeviceTags({ device, className }: { device: string; className?: string }) {
  const devices = splitDevices(device);
  if (devices.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-1", className)} aria-label="対応機器">
      {devices.map((d) => (
        <li key={d} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {d}
        </li>
      ))}
    </ul>
  );
}

function BatteryRow({
  battery,
  isNext,
  staleDays,
  onUndo,
}: {
  battery: BatterySummary;
  isNext: boolean;
  staleDays: number;
  onUndo: (chargeId: string) => void;
}) {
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
            {battery.stale && `(${staleDays}日以上充電していません)`}
          </span>
        </div>
        <DeviceTags device={battery.device} />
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

/** ログインしていないときに QR で記録された分。確定(充電の記録にする)か破棄を選ぶ。 */
function PendingScans({ pending }: { pending: { id: string; scannedAt: number; name: string }[] }) {
  const fetcher = useFetcher();
  if (pending.length === 0) return null;
  const busy = fetcher.state !== "idle";
  const send = (intent: string, ids: string[]) =>
    fetcher.submit(new URLSearchParams([["intent", intent], ...ids.map((id) => ["pendingId", id])]), { method: "post" });
  const all = pending.map((p) => p.id);
  return (
    <Card className="gap-3 border-sky-600/40">
      <CardHeader>
        <CardTitle className="text-base">未ログイン時の記録が {pending.length} 件あります</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y text-sm">
          {pending.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{p.name}</span> <span className="text-muted-foreground">{dateTime(p.scannedAt)}</span>
              </span>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => send("pending-confirm", [p.id])}>
                確定
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => send("pending-discard", [p.id])}>
                破棄
              </Button>
            </li>
          ))}
        </ul>
        {pending.length > 1 && (
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => send("pending-confirm", all)}>
              すべて確定
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => send("pending-discard", all)}>
              すべて破棄
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { groups, devices, selected, staleDays, archivedCount, pending } = loaderData;
  const undo = useFetcher();
  const onUndo = (...chargeIds: string[]) =>
    undo.submit(new URLSearchParams([["intent", "undo"], ...chargeIds.map((id) => ["chargeId", id])]), { method: "post" });

  // まとめて操作(充電・編集・QR ラベル)の選択状態。絞り込みで見えなくなったものは対象にしない。
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const visibleIds = groups.flatMap((g) => g.batteries.map((b) => b.id));
  const chosen = visibleIds.filter((id) => picked.has(id));
  const toggle = (ids: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const id of ids) on ? next.add(id) : next.delete(id);
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const idQuery = new URLSearchParams(chosen.map((id) => ["id", id])).toString();

  const chargeMany = useFetcher<typeof action>();
  const onChargeMany = () =>
    chargeMany.submit(new URLSearchParams([["intent", "charge-many"], ...chosen.map((id) => ["batteryId", id])]), { method: "post" });
  useEffect(() => {
    const ids = chargeMany.data && "chargeIds" in chargeMany.data ? chargeMany.data.chargeIds : null;
    if (!ids) return;
    stopSelecting();
    toast.success(`${ids.length}本の充電を記録しました`, { action: { label: "取り消す", onClick: () => onUndo(...ids) } });
  }, [chargeMany.data]);

  return (
    <div className={cn("space-y-4", selecting && "pb-20")}>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">バッテリー</h1>
        <div className="flex gap-2">
          {visibleIds.length > 1 && (
            <Button variant="outline" size="sm" onClick={selecting ? stopSelecting : () => setSelecting(true)}>
              {selecting ? <X /> : <ListChecks />} {selecting ? "やめる" : "まとめて操作"}
            </Button>
          )}
          {!selecting && (
            <Button asChild variant="outline" size="sm">
              <Link to="/batteries/new">
                <Plus /> 追加
              </Link>
            </Button>
          )}
        </div>
      </div>

      <PendingScans pending={pending} />

      <DeviceFilter devices={devices} selected={selected} />

      {groups.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            {selected ? `${selected} に対応するバッテリーはありません。` : "まだバッテリーがありません。「追加」から登録してください。"}
          </CardContent>
        </Card>
      )}

      {groups.map((g) => {
        const ids = g.batteries.map((b) => b.id);
        const all = ids.every((id) => picked.has(id));
        return (
          <Card key={g.model} className="gap-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-3 text-base">
                {selecting && (
                  <Checkbox
                    checked={all ? true : ids.some((id) => picked.has(id)) ? "indeterminate" : false}
                    onCheckedChange={() => toggle(ids, !all)}
                    aria-label={`${g.model || "型番なし"} をすべて選ぶ`}
                  />
                )}
                {g.model || "型番なし"}
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              {g.batteries.map((b) =>
                selecting ? (
                  <SelectableRow key={b.id} battery={b} checked={picked.has(b.id)} onToggle={() => toggle([b.id], !picked.has(b.id))} />
                ) : (
                  <BatteryRow key={b.id} battery={b} isNext={b.id === g.nextId} staleDays={staleDays} onUndo={onUndo} />
                ),
              )}
            </CardContent>
          </Card>
        );
      })}

      {archivedCount > 0 && !selecting && (
        <div className="text-center">
          <Button asChild variant="link" className="text-muted-foreground">
            <Link to="/archive">
              <Archive /> アーカイブ済み {archivedCount}本
            </Link>
          </Button>
        </div>
      )}

      {selecting && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 backdrop-blur">
          <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2 p-4">
            <span className="mr-auto text-sm text-muted-foreground">{chosen.length}本を選択中</span>
            <Button onClick={onChargeMany} disabled={chosen.length === 0 || chargeMany.state !== "idle"}>
              <BatteryCharging /> 充電した
            </Button>
            {chosen.length > 0 ? (
              <Button asChild variant="outline">
                <Link to={`/batteries/bulk?${idQuery}`}>
                  <Pencil /> 編集
                </Link>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                <Pencil /> 編集
              </Button>
            )}
            {chosen.length > 0 ? (
              <Button asChild variant="outline">
                <Link to={`/labels?${idQuery}`}>
                  <QrCode /> QR
                </Link>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                <QrCode /> QR
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
