import { Battery, BatteryCharging, Undo2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { Form, Link, redirect, useNavigation, useSubmit } from "react-router";
import { Button } from "~/components/ui/button";
import { deleteCharge } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { cancelPending, findScanTarget, recordScan } from "~/lib/server/scan";
import { userContext } from "~/lib/server/session";
import type { Route } from "./+types/q.$token";

/**
 * QR ラベルを読んだときに開く画面。ログインしていなくても開ける。
 * 開いた直後に POST で記録し(recordScan)、結果を URL に置き換える。GET では記録しないので、
 * リンクの先読みや再読み込みで記録は増えない。画面には取り消しボタンだけを出す。
 */

export const meta = ({ loaderData }: Route.MetaArgs) => [{ title: `${loaderData?.name ?? "充電"} | Battery Log` }];

type State = "scanning" | "charged" | "pending" | "ignored" | "undone" | "disabled";

export function loader({ request, params }: Route.LoaderArgs) {
  const target = findScanTarget(getDb(), params.token);
  if (!target) throw new Response("このQRコードのバッテリーは見つかりません。", { status: 404 });
  const q = new URL(request.url).searchParams;
  // 止めているときは記録しに行かない。
  const state: State = !target.qrEnabled
    ? "disabled"
    : q.has("undone")
      ? "undone"
      : q.has("ignored")
        ? "ignored"
        : q.get("charge")
          ? "charged"
          : q.get("pending")
            ? "pending"
            : "scanning";
  return { name: target.name, state, chargeId: q.get("charge"), pendingId: q.get("pending") };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const db = getDb();
  const viewer = context.get(userContext);
  const form = await request.formData();
  const here = `/q/${params.token}`;

  if (form.get("intent") === "scan") {
    const r = recordScan(db, viewer?.id ?? null, params.token);
    if (r.kind === "not_found") throw new Response("このQRコードのバッテリーは見つかりません。", { status: 404 });
    if (r.kind === "disabled") return redirect(here);
    if (r.kind === "charged") return redirect(`${here}?charge=${r.chargeId}`);
    if (r.kind === "pending") return redirect(`${here}?pending=${r.pendingId}`);
    return redirect(`${here}?ignored`);
  }
  if (form.get("intent") === "undo") {
    const chargeId = form.get("chargeId");
    const pendingId = form.get("pendingId");
    // 充電の記録は持ち主にしか消せない。仮の記録は、読んだ画面に出た id を知っていれば消せる。
    if (chargeId && viewer) deleteCharge(db, viewer.id, String(chargeId));
    const target = findScanTarget(db, params.token);
    if (pendingId && target) cancelPending(db, target.batteryId, String(pendingId));
    return redirect(`${here}?undone`);
  }
  throw new Response("不明な操作です。", { status: 400 });
}

const MESSAGE: Record<State, string> = {
  scanning: "充電を記録しています…",
  charged: "充電を記録しました",
  pending: "充電を記録しました。持ち主が次にログインしたときに確定します。",
  ignored: "少し前に記録済みのため、今回は記録しませんでした。",
  undone: "記録を取り消しました",
  disabled: "このQRコードは無効になっています。記録されません。",
};

export default function ScanCharge({ loaderData }: Route.ComponentProps) {
  const { name, state, chargeId, pendingId } = loaderData;
  const submit = useSubmit();
  const navigation = useNavigation();
  // 開発時の StrictMode では effect が2回走るので、1回だけ送る。
  const sent = useRef(false);

  useEffect(() => {
    if (state !== "scanning" || sent.current) return;
    sent.current = true;
    submit({ intent: "scan" }, { method: "post", replace: true });
  }, [state, submit]);

  const undoId = state === "charged" ? chargeId : state === "pending" ? pendingId : null;

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col items-center justify-center gap-6 p-6 text-center">
      <BatteryCharging className="size-14 text-muted-foreground" />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{name}</h1>
        <p className="text-muted-foreground">{MESSAGE[state]}</p>
      </div>
      {undoId && (
        <Form method="post" replace>
          <input type="hidden" name="intent" value="undo" />
          <input type="hidden" name={state === "charged" ? "chargeId" : "pendingId"} value={undoId} />
          <Button type="submit" variant="outline" size="lg" disabled={navigation.state !== "idle"}>
            <Undo2 /> 取り消す
          </Button>
        </Form>
      )}
      <Link to="/" className="mt-6 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Battery className="size-4" /> Battery Log
      </Link>
    </main>
  );
}
