import { data, Link, redirect } from "react-router";
import { BatteryForm } from "~/components/battery-form";
import { Badge } from "~/components/ui/badge";
import {
  bulkUpdateBatteries,
  commonValues,
  getBatteries,
  listDevices,
  listModels,
  mixedValueTexts,
} from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/batteries.bulk";

export const meta = () => [{ title: "まとめて編集 | Battery Log" }];

/** 対象は ?id=a&id=b のように渡す。 */
const idsOf = (request: Request) => new URL(request.url).searchParams.getAll("id");

export function loader({ request, context }: Route.LoaderArgs) {
  const userId = currentUser(context).id;
  const db = getDb();
  const ids = idsOf(request);
  // 何も選ばずに開いたら一覧へ戻す(getBatteries は ids が空だと全部を返すため、先に弾く)。
  const rows = ids.length > 0 ? getBatteries(db, userId, ids) : [];
  if (rows.length === 0) throw redirect("/");
  return {
    batteries: rows.map((b) => ({ id: b.id, name: b.name })),
    common: commonValues(rows),
    mixed: mixedValueTexts(rows),
    models: listModels(db, userId),
    devices: listDevices(db, userId),
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const result = bulkUpdateBatteries(getDb(), currentUser(context).id, idsOf(request), await request.formData());
  if (typeof result === "string") return data({ error: result }, { status: 400 });
  return redirect("/");
}

export default function BulkEdit({ loaderData, actionData }: Route.ComponentProps) {
  const { batteries, common, mixed, models, devices } = loaderData;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{batteries.length}本をまとめて編集</h1>
      <div className="flex flex-wrap gap-1.5">
        {batteries.map((b) => (
          <Badge key={b.id} variant="secondary" asChild>
            <Link to={`/batteries/${b.id}`}>{b.name}</Link>
          </Badge>
        ))}
      </div>
      <BatteryForm
        bulk
        values={common}
        mixed={mixed}
        models={models}
        devices={devices}
        error={actionData?.error}
        submitLabel="まとめて保存"
      />
    </div>
  );
}
