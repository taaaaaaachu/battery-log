import { useMemo, useRef, useState } from "react";
import { encode, renderSVG } from "uqr";
import { toast } from "sonner";
import { Copy, Download } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { QR_SIZES, qrFileName, qrLayout } from "~/lib/qr";

/** バッテリーの QR コード。画像(PNG)として保存したり、URL をコピーしたりできる。 */
export function QrShare({ url, name }: { url: string; name: string }) {
  const [px, setPx] = useState<number>(512);
  const urlRef = useRef<HTMLInputElement>(null);
  const svg = useMemo(() => renderSVG(url, { border: 2 }), [url]);

  function save() {
    const { data, size } = encode(url, { border: 2 });
    const { cell, offset } = qrLayout(px, size);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = "#000";
    data.forEach((row, y) => row.forEach((on, x) => on && ctx.fillRect(offset + x * cell, offset + y * cell, cell, cell)));
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = qrFileName(name, px);
      a.click();
      URL.revokeObjectURL(a.href);
    }, "image/png");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // http で開いているなどクリップボード API が使えないときは、選択してコピーする。
      urlRef.current?.select();
      document.execCommand("copy");
    }
    toast.success("URL をコピーしました");
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row">
      <div className="size-36 shrink-0 self-center rounded border bg-white [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="min-w-0 flex-1 space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="qr-url">URL</Label>
          <div className="flex gap-2">
            <Input id="qr-url" ref={urlRef} value={url} readOnly onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
            <Button type="button" variant="outline" onClick={copy}>
              <Copy /> コピー
            </Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="qr-size">画像の大きさ</Label>
          <div className="flex gap-2">
            <select
              id="qr-size"
              value={px}
              onChange={(e) => setPx(Number(e.target.value))}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm shadow-xs dark:bg-input/30"
            >
              {QR_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} × {s} px
                </option>
              ))}
            </select>
            <Button type="button" variant="outline" onClick={save}>
              <Download /> 画像を保存
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
