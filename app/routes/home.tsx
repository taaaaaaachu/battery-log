import { Archive, ListChecks, Plus, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { BatteryRow, SelectableRow } from "~/components/battery-row";
import { DeviceFilter } from "~/components/device-filter";
import { PendingScans } from "~/components/pending-scans";
import { SelectionBar } from "~/components/selection-bar";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Checkbox } from "~/components/ui/checkbox";
import { useCharge } from "~/hooks/use-charge";
import { addCharges, deleteCharge, listArchived, listBatteryGroups, listDevices } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { confirmPending, discardPending, listPending } from "~/lib/server/scan";
import { currentUser } from "~/lib/server/session";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/home";

export const meta = () => [{ title: "Battery Log" }];

export function loader({ request, context }: Route.LoaderArgs) {
  const userId = currentUser(context).id;
  const db = getDb();
  const devices = listDevices(db, userId);
  // 消した機器が URL に残っていたら絞り込まない。
  const device = new URL(request.url).searchParams.get("device");
  const selected = device && devices.includes(device) ? device : null;
  return {
    groups: listBatteryGroups(db, userId, selected ?? undefined),
    devices,
    selected,
    archivedCount: listArchived(db, userId).length,
    pending: listPending(db, userId),
  };
}

/** 充電の記録・取り消しと、未ログイン時の記録の確定・破棄。ほかの画面からも /?index に送ってくる。 */
export async function action({ request, context }: Route.ActionArgs) {
  const user = currentUser(context);
  const db = getDb();
  const form = await request.formData();
  const all = (key: string) => form.getAll(key).map(String);
  switch (form.get("intent")) {
    case "charge":
      return { chargeIds: addCharges(db, user.id, all("batteryId")) };
    case "undo":
      for (const id of all("chargeId")) deleteCharge(db, user.id, id);
      return null;
    case "pending-confirm":
      confirmPending(db, user.id, all("pendingId"));
      return null;
    case "pending-discard":
      discardPending(db, user.id, all("pendingId"));
      return null;
  }
  throw new Response("不明な操作です。", { status: 400 });
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { groups, devices, selected, archivedCount, pending } = loaderData;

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
  const { charge, busy: charging } = useCharge(stopSelecting);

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
            {selected
              ? `${selected} に対応するバッテリーはありません。`
              : "まだバッテリーがありません。「追加」から登録してください。"}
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
                  <SelectableRow
                    key={b.id}
                    battery={b}
                    checked={picked.has(b.id)}
                    onToggle={() => toggle([b.id], !picked.has(b.id))}
                  />
                ) : (
                  <BatteryRow key={b.id} battery={b} isNext={b.id === g.nextId} />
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
        <SelectionBar
          ids={chosen}
          charging={charging}
          onCharge={() => charge(chosen, `${chosen.length}本の充電を記録しました`)}
        />
      )}
    </div>
  );
}
