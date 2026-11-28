import { data, redirect } from "react-router";
import { BatteryForm } from "~/components/battery-form";
import { nextName } from "~/lib/devices";
import { createBattery, getBattery, listDevices, listModels, parseBatteryForm } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/batteries.new";

export const meta = ({ loaderData }: Route.MetaArgs) => [
  { title: `${loaderData?.copyOf ? "バッテリーを複製" : "バッテリーを追加"} | Battery Log` },
];

export function loader({ request, context }: Route.LoaderArgs) {
  const userId = currentUser(context).id;
  const db = getDb();
  // ?from=<id> なら、そのバッテリーの内容を入れた状態で開く(同じ種類を何本も持っているとき用)。
  const fromId = new URL(request.url).searchParams.get("from");
  const source = fromId ? getBattery(db, userId, fromId)?.battery : null;
  const values = source
    ? {
        name: nextName(source.name),
        model: source.model,
        device: source.device,
        purchasedOn: source.purchasedOn,
        note: source.note,
        maxCycles: source.maxCycles,
        staleDays: source.staleDays,
        // 充電回数は1本ごとに違うので引き継がない。
        initialCount: 0,
      }
    : undefined;
  return { models: listModels(db, userId), devices: listDevices(db, userId), values, copyOf: source?.name ?? null };
}

export async function action({ request, context }: Route.ActionArgs) {
  const input = parseBatteryForm(await request.formData());
  if (typeof input === "string") return data({ error: input }, { status: 400 });
  createBattery(getDb(), currentUser(context).id, input);
  return redirect("/");
}

export default function NewBattery({ loaderData, actionData }: Route.ComponentProps) {
  const { models, devices, values, copyOf } = loaderData;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{copyOf ? "バッテリーを複製" : "バッテリーを追加"}</h1>
      {copyOf && (
        <p className="text-sm text-muted-foreground">
          {copyOf} の内容を入れてあります。名前などを確かめて追加してください。
        </p>
      )}
      <BatteryForm
        key={copyOf ?? "new"}
        values={values}
        models={models}
        devices={devices}
        error={actionData?.error}
        submitLabel="追加"
      />
    </div>
  );
}
