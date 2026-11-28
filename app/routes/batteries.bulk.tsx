import { data, Link, redirect } from "react-router";
import { BatteryForm } from "~/components/battery-form";
import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { bulkUpdateBatteries, commonValues, getBatteries, listModels } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/batteries.bulk";

export const meta = () => [{ title: "まとめて編集 | Battery Log" }];

/** 対象は ?id=a&id=b のように渡す。 */
const idsOf = (request: Request) => new URL(request.url).searchParams.getAll("id");

export function loader({ request, context }: Route.LoaderArgs) {
  const userId = currentUser(context).id;
  const db = getDb();
  const rows = getBatteries(db, userId, idsOf(request));
  if (rows.length === 0) throw redirect("/");
  return {
    batteries: rows.map((b) => ({ id: b.id, name: b.name })),
    common: commonValues(rows),
    models: listModels(db, userId),
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const result = bulkUpdateBatteries(getDb(), currentUser(context).id, idsOf(request), await request.formData());
  if (typeof result === "string") return data({ error: result }, { status: 400 });
  return redirect("/");
}

export default function BulkEdit({ loaderData, actionData }: Route.ComponentProps) {
  const { batteries, common, models } = loaderData;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{batteries.length}本をまとめて編集</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">対象</CardTitle>
          <CardDescription>
            全部で同じ値の項目だけ編集できます。名前は1本ずつ詳細画面で変えてください。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5">
          {batteries.map((b) => (
            <Badge key={b.id} variant="secondary" asChild>
              <Link to={`/batteries/${b.id}`}>{b.name}</Link>
            </Badge>
          ))}
        </CardContent>
      </Card>
      <BatteryForm bulk values={common} models={models} error={actionData?.error} submitLabel="まとめて保存" />
    </div>
  );
}
