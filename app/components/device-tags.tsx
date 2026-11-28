import { splitDevices } from "~/lib/devices";
import { cn } from "~/lib/utils";

/** 対応機器を1つずつ灰色の楕円のタグで並べる。 */
export function DeviceTags({ device, className }: { device: string; className?: string }) {
  const devices = splitDevices(device);
  if (devices.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-1", className)} aria-label="対応機器">
      {devices.map((d) => (
        <li key={d} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {d}
        </li>
      ))}
    </ul>
  );
}
