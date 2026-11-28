import type { ReactNode } from "react";
import { Link } from "react-router";
import { BatteryCharging, Pencil, QrCode } from "lucide-react";
import { Button } from "~/components/ui/button";

/** to があればリンク、なければ押せないボタン。 */
function LinkButton({ to, children }: { to: string | null; children: ReactNode }) {
  if (!to)
    return (
      <Button variant="outline" disabled>
        {children}
      </Button>
    );
  return (
    <Button asChild variant="outline">
      <Link to={to}>{children}</Link>
    </Button>
  );
}

/** まとめて操作の選択中に画面の下に出すバー。 */
export function SelectionBar({ ids, onCharge, charging }: { ids: string[]; onCharge: () => void; charging: boolean }) {
  const query = ids.length > 0 ? new URLSearchParams(ids.map((id) => ["id", id])).toString() : null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2 p-4">
        <span className="mr-auto text-sm text-muted-foreground">{ids.length}本を選択中</span>
        <Button onClick={onCharge} disabled={ids.length === 0 || charging}>
          <BatteryCharging /> 充電した
        </Button>
        <LinkButton to={query && `/batteries/bulk?${query}`}>
          <Pencil /> 編集
        </LinkButton>
        <LinkButton to={query && `/labels?${query}`}>
          <QrCode /> QR
        </LinkButton>
      </div>
    </div>
  );
}
