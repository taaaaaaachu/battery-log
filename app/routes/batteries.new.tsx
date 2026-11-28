import { data, redirect } from "react-router";
import { BatteryForm } from "~/components/battery-form";
import { createBattery, listModels, parseBatteryForm } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/batteries.new";

export const meta = () => [{ title: "バッテリーを追加 | Battery Log" }];

export function loader({ context }: Route.LoaderArgs) {
  return { models: listModels(getDb(), currentUser(context).id) };
}

export async function action({ request, context }: Route.ActionArgs) {
  const input = parseBatteryForm(await request.formData());
  if (typeof input === "string") return data({ error: input }, { status: 400 });
  createBattery(getDb(), currentUser(context).id, input);
  return redirect("/");
}

export default function NewBattery({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">バッテリーを追加</h1>
      <BatteryForm models={loaderData.models} error={actionData?.error} submitLabel="追加" />
    </div>
  );
}
