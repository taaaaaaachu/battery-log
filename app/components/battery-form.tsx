import { Form, useNavigation } from "react-router";
import { DeviceInput } from "~/components/device-input";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import type { BatteryInput } from "~/lib/server/batteries";

/**
 * バッテリーの追加・編集フォーム。models・devices は入力候補(これまでの型番・対応機器)。
 * bulk なら一括編集用: 名前を出さず、values に無い項目(値がばらばら)は読み取り専用にして
 * mixed の表示用テキストを見せる。読み取り専用の欄は name を持たないので送信されず、
 * サーバーは送られた項目だけを書き換える。
 */
export function BatteryForm({
  values,
  models,
  devices,
  error,
  submitLabel,
  bulk = false,
  mixed: mixedText = {},
}: {
  values?: Partial<BatteryInput>;
  models: string[];
  devices: string[];
  error?: string;
  submitLabel: string;
  bulk?: boolean;
  /** 一括編集で値がばらばらの項目の表示用テキスト。 */
  mixed?: Partial<Record<keyof BatteryInput, string>>;
}) {
  const navigation = useNavigation();
  const mixed = (k: keyof BatteryInput) => bulk && !(values && k in values);
  // 値がばらばらの項目は読み取り専用にし、それぞれの値を並べて見せる。
  const field = (k: keyof BatteryInput, fallback: string | number = "", placeholder?: string) =>
    mixed(k)
      ? {
          id: k,
          readOnly: true,
          value: mixedText[k] ?? "",
          className: "bg-muted text-muted-foreground focus-visible:ring-0",
        }
      : { id: k, name: k, defaultValue: values?.[k] ?? fallback, placeholder };

  return (
    <Form method="post" className="space-y-4">
      <input type="hidden" name="intent" value="save" />
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!bulk && (
        <div className="space-y-1.5">
          <Label htmlFor="name">名前</Label>
          <Input {...field("name", "", "例: 1号")} required maxLength={50} />
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="model">型番</Label>
        <Input {...field("model", "", "例: NP-FZ100")} list="models" maxLength={50} />
        <datalist id="models">
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </div>
      <div>
        <div className="space-y-1.5">
          <Label htmlFor="device">対応機器</Label>
          {mixed("device") ? (
            <Input {...field("device")} />
          ) : (
            <DeviceInput id="device" name="device" defaultValue={values?.device ?? ""} options={devices} />
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="maxCycles">寿命の目安(回)</Label>
          <Input {...field("maxCycles", "", "例: 500")} type={mixed("maxCycles") ? "text" : "number"} min={1} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="initialCount">これまでの充電回数</Label>
          <Input {...field("initialCount", 0)} type={mixed("initialCount") ? "text" : "number"} min={0} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="purchasedOn">購入日</Label>
          {mixed("purchasedOn") ? (
            <Input {...field("purchasedOn")} />
          ) : (
            // iOS Safari は日付欄を独自描画して幅・高さを無視するので、appearance を外す
            <Input
              {...field("purchasedOn")}
              type="date"
              className="appearance-none [&::-webkit-date-and-time-value]:text-left"
            />
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="staleDays">警告までの日数</Label>
          <Input {...field("staleDays", 60)} type={mixed("staleDays") ? "text" : "number"} min={0} max={3650} />
          {!mixed("staleDays") && (
            <p className="text-xs text-muted-foreground">充電しないままこの日数がたつと知らせる。0 で知らせない</p>
          )}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="note">メモ</Label>
        <Textarea {...field("note", "", "例: 純正 / 互換")} maxLength={1000} />
      </div>
      <Button type="submit" disabled={navigation.state !== "idle"}>
        {submitLabel}
      </Button>
    </Form>
  );
}
