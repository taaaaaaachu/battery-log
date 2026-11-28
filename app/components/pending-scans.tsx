import { useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { dateTime } from "~/lib/format";

/** ログインしていないときに QR で記録された分。確定(充電の記録にする)か破棄を選ぶ。 */
export function PendingScans({ pending }: { pending: { id: string; scannedAt: number; name: string }[] }) {
  const fetcher = useFetcher();
  if (pending.length === 0) return null;
  const busy = fetcher.state !== "idle";
  const send = (intent: "pending-confirm" | "pending-discard", ids: string[]) =>
    fetcher.submit(new URLSearchParams([["intent", intent], ...ids.map((id) => ["pendingId", id])]), {
      method: "post",
      action: "/?index",
    });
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
                <span className="font-medium">{p.name}</span>{" "}
                <span className="text-muted-foreground">{dateTime(p.scannedAt)}</span>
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
