import { Link } from "react-router";
import { cn } from "~/lib/utils";

/** 一覧を対応機器で絞り込むチップ。選んだ機器は ?device= に入れる。 */
export function DeviceFilter({ devices, selected }: { devices: string[]; selected: string | null }) {
  if (devices.length === 0) return null;
  const chip = (label: string, to: string, active: boolean) => (
    <Link
      key={label}
      to={to}
      replace
      preventScrollReset
      aria-current={active ? "true" : undefined}
      className={cn(
        "shrink-0 rounded-full border px-3 py-1 text-sm transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="対応機器で絞り込む" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {chip("すべて", "/", selected === null)}
      {devices.map((d) => chip(d, `/?device=${encodeURIComponent(d)}`, d === selected))}
    </nav>
  );
}
