import { Link } from "react-router";
import { Card, CardContent } from "~/components/ui/card";
import { dateTime } from "~/lib/format";
import { listArchived } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/archive";

export const meta = () => [{ title: "アーカイブ | Battery Log" }];

export function loader({ context }: Route.LoaderArgs) {
  return { batteries: listArchived(getDb(), currentUser(context).id) };
}

export default function ArchiveList({ loaderData }: Route.ComponentProps) {
  const { batteries } = loaderData;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">アーカイブ</h1>
      <Card>
        <CardContent className="divide-y">
          {batteries.length === 0 && (
            <p className="py-6 text-center text-muted-foreground">アーカイブしたバッテリーはありません。</p>
          )}
          {batteries.map((b) => (
            <Link key={b.id} to={`/batteries/${b.id}`} className="block py-3">
              <div className="font-medium">{b.name}</div>
              <div className="text-sm text-muted-foreground">
                {[b.model, `${b.count} 回`, `${dateTime(b.archivedAt)} にアーカイブ`].filter(Boolean).join(" ・ ")}
              </div>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
