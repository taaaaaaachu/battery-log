import { useState } from "react";
import { data, Form, Link, redirect, useFetcher } from "react-router";
import { Archive, ArchiveRestore, BatteryCharging, Copy, Printer, RefreshCw, Trash2 } from "lucide-react";
import { QrShare } from "~/components/qr-share";
import { Switch } from "~/components/ui/switch";
import { cn } from "~/lib/utils";
import { publicOrigin } from "~/lib/server/http";
import { Badge } from "~/components/ui/badge";
import { BatteryForm } from "~/components/battery-form";
import { LifeBadge, LifeProgress } from "~/components/life-badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import { dateTime } from "~/lib/format";
import { addCharge, deleteBattery, deleteCharge, getBattery, listDevices, listModels, parseBatteryForm, regenerateQrToken, setArchived, setQrEnabled, updateBattery } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/batteries.$id";

export const meta = ({ loaderData }: Route.MetaArgs) => [{ title: `${loaderData?.battery.name ?? "バッテリー"} | Battery Log` }];

export function loader({ request, params, context }: Route.LoaderArgs) {
  const user = currentUser(context);
  const db = getDb();
  const found = getBattery(db, user.id, params.id);
  if (!found) throw new Response("バッテリーが見つかりません。", { status: 404 });
  return {
    ...found,
    models: listModels(db, user.id),
    devices: listDevices(db, user.id),
    qrUrl: `${publicOrigin(request)}/q/${found.battery.qrToken}`,
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const user = currentUser(context);
  const db = getDb();
  const form = await request.formData();
  switch (form.get("intent")) {
    case "save": {
      const input = parseBatteryForm(form);
      if (typeof input === "string") return data({ error: input }, { status: 400 });
      updateBattery(db, user.id, params.id, input);
      return redirect("/");
    }
    case "charge": {
      // 日時はブラウザのタイムゾーンで解釈した epoch ミリ秒で受け取る。
      const at = Number(form.get("at"));
      if (!Number.isFinite(at) || at <= 0 || at > Date.now() + 60_000) return data({ error: "日時が正しくありません。" }, { status: 400 });
      addCharge(db, user.id, params.id, at);
      return null;
    }
    case "delete-charge":
      deleteCharge(db, user.id, String(form.get("chargeId")));
      return null;
    case "qr-regenerate":
      regenerateQrToken(db, user.id, params.id);
      return null;
    case "qr":
      setQrEnabled(db, user.id, params.id, form.get("enabled") === "true");
      return null;
    case "archive":
      setArchived(db, user.id, params.id, true);
      return redirect("/");
    case "unarchive":
      setArchived(db, user.id, params.id, false);
      return null;
    case "delete":
      deleteBattery(db, user.id, params.id);
      return redirect("/");
  }
  throw new Response("不明な操作です。", { status: 400 });
}

/** datetime-local の初期値(いまの時刻)。 */
function nowLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function AddChargeForm() {
  const [local, setLocal] = useState(nowLocal);
  return (
    <Form method="post" className="flex gap-2">
      <input type="hidden" name="intent" value="charge" />
      <input type="hidden" name="at" value={new Date(local).getTime() || ""} />
      <Input type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} max={nowLocal()} className="w-fit" required />
      <Button type="submit" variant="outline">
        <BatteryCharging /> この日時で記録
      </Button>
    </Form>
  );
}

/** QR コードでの記録のオン/オフ。切り替えたらすぐ保存する(画面の表示は保存の結果を待たずに変える)。 */
function QrToggle({ enabled }: { enabled: boolean }) {
  const fetcher = useFetcher();
  const shown = fetcher.formData ? fetcher.formData.get("enabled") === "true" : enabled;
  return (
    <label className="flex items-center gap-3 text-sm font-medium">
      <Switch checked={shown} onCheckedChange={(on) => fetcher.submit({ intent: "qr", enabled: String(on) }, { method: "post" })} />
      QR コードで記録できるようにする
    </label>
  );
}

export default function BatteryDetail({ loaderData, actionData }: Route.ComponentProps) {
  const { battery, history, models, devices, qrUrl } = loaderData;
  const recorded = history.length;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            {battery.name} <LifeBadge life={battery.life} />
            {battery.archivedAt && <Badge variant="secondary">アーカイブ済み</Badge>}
            <Button asChild variant="outline" size="sm" className="ml-auto">
              <Link to={`/batteries/new?from=${battery.id}`}>
                <Copy /> 複製
              </Link>
            </Button>
          </CardTitle>
          <CardDescription>
            {[battery.model, battery.device].filter(Boolean).join(" ・ ") || "型番・対応機器なし"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-3xl font-bold tabular-nums">
            {battery.count}
            <span className="text-base font-normal text-muted-foreground">
              {battery.maxCycles && ` / ${battery.maxCycles}`} 回
            </span>
          </div>
          <LifeProgress count={battery.count} maxCycles={battery.maxCycles} life={battery.life} />
          {battery.initialCount > 0 && (
            <p className="text-sm text-muted-foreground">
              記録を始める前の {battery.initialCount} 回 + 記録した {recorded} 回
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>充電の履歴</CardTitle>
          <CardDescription>過去の充電をあとから記録したり、間違えた記録を消したりできます。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <AddChargeForm />
          {actionData?.error && <p className="text-sm text-destructive">{actionData.error}</p>}
          {recorded === 0 && <p className="text-sm text-muted-foreground">まだ記録がありません。</p>}
          <ul className="divide-y">
            {history.map((h, i) => (
              <li key={h.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-12 text-right text-muted-foreground tabular-nums">{battery.initialCount + recorded - i} 回目</span>
                <span className="flex-1">{dateTime(h.chargedAt)}</span>
                <Form method="post">
                  <input type="hidden" name="intent" value="delete-charge" />
                  <input type="hidden" name="chargeId" value={h.id} />
                  <Button type="submit" variant="ghost" size="icon" aria-label="この記録を削除">
                    <Trash2 />
                  </Button>
                </Form>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            QR コード
            <Button asChild variant="outline" size="sm" className="ml-auto">
              <Link to={`/labels?id=${battery.id}`}>
                <Printer /> ラベルを印刷
              </Link>
            </Button>
          </CardTitle>
          <CardDescription>
            {battery.qrEnabled
              ? "読み込むと、このバッテリーの充電を記録します。"
              : "無効にしています。読み込んでも記録されません(URL は変わらないので、有効に戻せば印刷済みのラベルも使えます)。"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <QrToggle enabled={battery.qrEnabled} />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <RefreshCw /> QR コードを作り直す
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>QR コードを作り直しますか?</AlertDialogTitle>
                  <AlertDialogDescription>
                    新しい URL の QR コードになります。今の QR コード(印刷したラベルや保存した画像)は、読んでも記録されなくなり、元に戻せません。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>やめる</AlertDialogCancel>
                  <Form method="post">
                    <input type="hidden" name="intent" value="qr-regenerate" />
                    <AlertDialogAction type="submit" className="w-full">
                      作り直す
                    </AlertDialogAction>
                  </Form>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          <div className={cn(!battery.qrEnabled && "opacity-50")}>
            <QrShare key={qrUrl} url={qrUrl} name={battery.name} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>編集</CardTitle>
        </CardHeader>
        <CardContent>
          <BatteryForm key={battery.id} values={battery} models={models} devices={devices} submitLabel="保存" />
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
      <Form method="post">
        <input type="hidden" name="intent" value={battery.archivedAt ? "unarchive" : "archive"} />
        <Button type="submit" variant="outline">
          {battery.archivedAt ? <ArchiveRestore /> : <Archive />} {battery.archivedAt ? "アーカイブから戻す" : "アーカイブ"}
        </Button>
      </Form>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">
            <Trash2 /> このバッテリーを削除
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{battery.name} を削除しますか?</AlertDialogTitle>
            <AlertDialogDescription>充電の履歴もすべて消え、元に戻せません。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>やめる</AlertDialogCancel>
            <Form method="post">
              <input type="hidden" name="intent" value="delete" />
              <AlertDialogAction type="submit" className="w-full">
                削除する
              </AlertDialogAction>
            </Form>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>
    </div>
  );
}
