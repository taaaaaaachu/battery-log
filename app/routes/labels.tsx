import { Printer } from "lucide-react";
import { renderSVG } from "uqr";
import { Button } from "~/components/ui/button";
import { getBatteries } from "~/lib/server/batteries";
import { getDb } from "~/lib/server/db";
import { publicOrigin } from "~/lib/server/http";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/labels";

/** QR ラベルの印刷画面。?id=a&id=b で選んだもの、指定がなければ全部。QR を読むと /q/<トークン> が開いて充電を記録する。 */

export const meta = () => [{ title: "QR ラベル | Battery Log" }];

export function loader({ request, context }: Route.LoaderArgs) {
  const userId = currentUser(context).id;
  const db = getDb();
  const rows = getBatteries(db, userId, new URL(request.url).searchParams.getAll("id"));
  const origin = publicOrigin(request);
  return {
    labels: rows.map((b) => ({
      id: b.id,
      name: b.name,
      model: b.model,
      svgUrl: `data:image/svg+xml,${encodeURIComponent(renderSVG(`${origin}/q/${b.qrToken}`, { border: 1 }))}`,
    })),
  };
}

export default function Labels({ loaderData }: Route.ComponentProps) {
  const { labels } = loaderData;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <h1 className="text-xl font-semibold">QR ラベル({labels.length}枚)</h1>
        <Button onClick={() => window.print()}>
          <Printer /> 印刷
        </Button>
      </div>
      {/* 印刷すると 1 枚 約 3cm 角。読むとその場で充電を記録する。 */}
      <div className="flex flex-wrap gap-[2mm]">
        {labels.map((l) => (
          <div
            key={l.id}
            className="flex w-[30mm] break-inside-avoid flex-col items-center rounded border border-dashed bg-white p-[1.5mm] text-black"
          >
            <img src={l.svgUrl} alt={`${l.name} の QR コード`} className="size-[24mm]" />
            <div className="w-full truncate text-center text-[8pt] font-semibold leading-tight">{l.name}</div>
            {l.model && <div className="w-full truncate text-center text-[6pt] leading-tight">{l.model}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
