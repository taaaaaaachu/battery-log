import { useEffect, useRef } from "react";
import { Form, redirect, useNavigation, useSubmit } from "react-router";
import { BatteryCharging, Undo2 } from "lucide-react";
import { Button } from "~/components/ui/button";
import { addCharge, deleteCharge, getBattery } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/q.$id";

/**
 * QR ラベルを読んだときに開く画面。開いたら充電を記録し、取り消しボタンだけを出す。
 * 記録は開いた直後に POST で行い、終わったら ?done=<記録の id> へ置き換える。
 * GET では記録しないので、リンクの先読みや再読み込みで二重に記録されない。
 */

export const meta = ({ loaderData }: Route.MetaArgs) => [{ title: `${loaderData?.name ?? "充電"} | Battery Log` }];

export function loader({ request, params, context }: Route.LoaderArgs) {
  const found = getBattery(getDb(), currentUser(context).id, params.id);
  if (!found) throw new Response("バッテリーが見つかりません。", { status: 404 });
  const search = new URL(request.url).searchParams;
  const state = search.has("undone") ? "undone" : search.get("done") ? "done" : "pending";
  return { name: found.battery.name, count: found.battery.count, state, chargeId: search.get("done") } as const;
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const user = currentUser(context);
  const db = getDb();
  const form = await request.formData();
  if (form.get("intent") === "charge") {
    const chargeId = addCharge(db, user.id, params.id);
    if (!chargeId) throw new Response("バッテリーが見つかりません。", { status: 404 });
    return redirect(`/q/${params.id}?done=${chargeId}`);
  }
  if (form.get("intent") === "undo") {
    deleteCharge(db, user.id, String(form.get("chargeId")));
    return redirect(`/q/${params.id}?undone`);
  }
  throw new Response("不明な操作です。", { status: 400 });
}

export default function ScanCharge({ loaderData }: Route.ComponentProps) {
  const { name, count, state, chargeId } = loaderData;
  const submit = useSubmit();
  const navigation = useNavigation();
  // 開発時の StrictMode では effect が2回走るので、1回だけ送るようにする。
  const sent = useRef(false);

  useEffect(() => {
    if (state !== "pending" || sent.current) return;
    sent.current = true;
    submit({ intent: "charge" }, { method: "post", replace: true });
  }, [state]);

  return (
    <div className="flex min-h-[60svh] flex-col items-center justify-center gap-6 text-center">
      <BatteryCharging className="size-14 text-muted-foreground" />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{name}</h1>
        <p className="text-muted-foreground">
          {state === "pending" && "充電を記録しています…"}
          {state === "done" && (
            <>
              充電を記録しました(<span className="tabular-nums">{count}</span> 回目)
            </>
          )}
          {state === "undone" && "記録を取り消しました"}
        </p>
      </div>
      {state === "done" && chargeId && (
        <Form method="post" replace>
          <input type="hidden" name="intent" value="undo" />
          <input type="hidden" name="chargeId" value={chargeId} />
          <Button type="submit" variant="outline" size="lg" disabled={navigation.state !== "idle"}>
            <Undo2 /> 取り消す
          </Button>
        </Form>
      )}
    </div>
  );
}
