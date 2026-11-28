import { X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Checkbox } from "~/components/ui/checkbox";
import { joinDevices, splitDevices, takeDevices } from "~/lib/devices";
import { cn } from "~/lib/utils";

/**
 * 対応機器の入力欄。選んだ機器をチップで並べ、フォーカスするとこれまでの機器を
 * チェックボックスで選べる一覧が開く。自由入力は , 、 / か Enter で確定して一覧に足す。
 * 送信する値は hidden の name に「 / 」区切りで入れる(入力途中の文字も含め、取りこぼさない)。
 */
export function DeviceInput({
  id,
  name,
  defaultValue,
  options,
}: {
  id: string;
  name: string;
  defaultValue: string;
  /** これまでに使った機器。 */
  options: string[];
}) {
  const [selected, setSelected] = useState(() => splitDevices(defaultValue));
  const [added, setAdded] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  // 一覧はこれまでの機器・この画面で足した機器・いま選ばれている機器をまとめたもの。
  const all = [...new Set([...options, ...added, ...selected])];
  // 名前の中の区切り文字はエスケープして送る(「Ozmo/360」→「Ozmo\/360」)。
  const value = joinDevices([...new Set([...selected, ...splitDevices(text)])]);

  const add = (devices: string[]) => {
    if (devices.length === 0) return;
    setAdded((prev) => [...new Set([...prev, ...devices])]);
    setSelected((prev) => [...new Set([...prev, ...devices])]);
  };
  const toggle = (d: string) => setSelected((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const onChange = (v: string) => {
    const { done, rest } = takeDevices(v);
    add(done);
    setText(rest);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      // フォームを送信せず、入力中の機器を確定する。
      e.preventDefault();
      add(splitDevices(text));
      setText("");
    } else if (e.key === "Backspace" && text === "" && selected.length > 0) {
      setSelected((prev) => prev.slice(0, -1));
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  // 入力欄から一覧のチェックボックスへフォーカスが移っても閉じない。外へ出たら閉じて、入力中の文字を確定する。
  const onBlur = (e: React.FocusEvent) => {
    if (rootRef.current?.contains(e.relatedTarget as Node | null)) return;
    setOpen(false);
    add(splitDevices(text));
    setText("");
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 中の入力欄や一覧からフォーカスが外へ出たかを、まとめて受け取るため(操作はさせない)。
    <div ref={rootRef} className="relative" onBlur={onBlur}>
      <input type="hidden" name={name} value={value} />
      {/* チップの並ぶ枠全体を入力欄のラベルにして、どこを押しても入力欄にフォーカスが移るようにする。 */}
      <label
        htmlFor={id}
        className={cn(
          "flex min-h-9 w-full cursor-text flex-wrap items-center gap-1 rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs dark:bg-input/30",
          open && "border-ring ring-[3px] ring-ring/50",
        )}
      >
        {selected.map((d) => (
          <span key={d} className="inline-flex items-center gap-0.5 rounded bg-secondary py-0.5 pr-0.5 pl-1.5 text-xs">
            {d}
            <button
              type="button"
              className="rounded p-0.5 hover:bg-background"
              onMouseDown={(e) => e.preventDefault()}
              aria-label={`${d} を外す`}
              onClick={() => toggle(d)}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          placeholder={selected.length === 0 ? "例: α7 IV, α7C" : ""}
          className="min-w-20 flex-1 bg-transparent py-0.5 outline-none placeholder:text-muted-foreground"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          autoComplete="off"
        />
      </label>
      {open && (
        // 案内も一覧と同じ浮いた枠に入れ、開閉でまわりの配置がずれないようにする(ずれると下のボタンを押し損なう)。
        // biome-ignore lint/a11y/noStaticElementInteractions: マウスで押したときにフォーカスを入力欄に残し、一覧が閉じないようにするだけ(キーボードでは Tab で中のチェックボックスへ移れる)。
        <div
          id={listId}
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          <p className="px-2 py-1 text-xs text-muted-foreground">
            , 、 / を名前に含めるときは前に \ を付けます(例: Ozmo\/360)
          </p>
          {all.map((d) => (
            <label
              key={d}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent"
            >
              <Checkbox checked={selected.includes(d)} onCheckedChange={() => toggle(d)} />
              {d}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
