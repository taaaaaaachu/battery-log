import { Copy, Download } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { encode, renderSVG } from "uqr";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { QR_SIZES, qrFileName, qrImageSize, qrLayout } from "~/lib/qr";

/**
 * バッテリーの QR コード。下に自由な文字のラベルを付けて画像(PNG)で保存したり、URL をコピーしたりできる。
 * ラベルの初期値はバッテリーの名前。空にすると QR だけの正方形の画像になる。
 */
export function QrShare({ url, name }: { url: string; name: string }) {
  const [px, setPx] = useState<number>(512);
  const [label, setLabel] = useState(name);
  const urlRef = useRef<HTMLInputElement>(null);
  const svgUrl = useMemo(() => `data:image/svg+xml,${encodeURIComponent(renderSVG(url, { border: 2 }))}`, [url]);
  const text = label.trim();

  function save() {
    const { data, size } = encode(url, { border: 2 });
    const { cell, offset } = qrLayout(px, size);
    const { width, height, labelHeight } = qrImageSize(px, text !== "");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#000";
    for (const [y, row] of data.entries()) {
      for (const [x, on] of row.entries()) if (on) ctx.fillRect(offset + x * cell, offset + y * cell, cell, cell);
    }
    if (text) {
      // 帯の高さの6割を基準に、幅の9割に収まるまで文字を小さくする。
      let fontSize = Math.round(labelHeight * 0.6);
      const font = (s: number) => `600 ${s}px system-ui, "Hiragino Sans", "Yu Gothic UI", sans-serif`;
      ctx.font = font(fontSize);
      while (fontSize > 8 && ctx.measureText(text).width > width * 0.9) ctx.font = font(--fontSize);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // QR の白い余白に少し食い込ませて、QR と文字の間を詰める。
      ctx.fillText(text, width / 2, px - offset / 2 + labelHeight / 2);
    }
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = qrFileName(text || name, px);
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
      <figure className="flex w-36 shrink-0 flex-col self-center rounded border bg-white pb-1 text-black">
        <img src={svgUrl} alt={`${name} の QR コード`} className="size-36" />
        {text && <figcaption className="-mt-1 truncate px-1 text-center text-xs font-semibold">{text}</figcaption>}
      </figure>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="qr-label">ラベル</Label>
          <Input
            id="qr-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={40}
            placeholder="空にすると QR だけの画像"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="qr-size">画像の大きさ(幅)</Label>
          <div className="flex gap-2">
            <select
              id="qr-size"
              value={px}
              onChange={(e) => setPx(Number(e.target.value))}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm shadow-xs dark:bg-input/30"
            >
              {QR_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} px
                </option>
              ))}
            </select>
            <Button type="button" variant="outline" onClick={save}>
              <Download /> 画像を保存
            </Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="qr-url">URL</Label>
          <div className="flex gap-2">
            <Input
              id="qr-url"
              ref={urlRef}
              value={url}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono text-xs"
            />
            <Button type="button" variant="outline" onClick={copy}>
              <Copy /> コピー
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
