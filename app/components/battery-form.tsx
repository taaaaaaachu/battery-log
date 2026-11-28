import { Form, useNavigation } from "react-router";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { Alert, AlertDescription } from "~/components/ui/alert";

interface Values {
  name: string;
  model: string;
  device: string;
  purchasedOn: string | null;
  note: string;
  maxCycles: number | null;
  initialCount: number;
}

const MIXED_PLACEHOLDER = "バッテリーごとに違うため編集できません";

/**
 * バッテリーの追加・編集フォーム。models は入力候補(既存の型番)。
 * bulk なら一括編集用: 名前を出さず、values に無い項目(値がばらばら)は編集できなくする。
 * 無効にした入力欄は送信されないので、サーバーは送られた項目だけを書き換える。
 */
export function BatteryForm({
  values,
  models,
  error,
  submitLabel,
  bulk = false,
}: {
  values?: Partial<Values>;
  models: string[];
  error?: string;
  submitLabel: string;
  bulk?: boolean;
}) {
  const navigation = useNavigation();
  const mixed = (k: keyof Values) => bulk && !(values && k in values);
  // 値がばらばらの項目は空欄・無効にし、なぜ触れないかを placeholder で伝える。
  const field = (k: keyof Values, fallback: string | number = "", placeholder?: string) =>
    mixed(k)
      ? { id: k, name: k, disabled: true, defaultValue: "", placeholder: MIXED_PLACEHOLDER }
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
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="model">型番</Label>
          <Input {...field("model", "", "例: NP-FZ100")} list="models" maxLength={50} />
          <datalist id="models">
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="device">対応機器</Label>
          <Input {...field("device", "", "例: α7 IV, α7C")} maxLength={200} />
          <p className="text-xs text-muted-foreground">複数あるときはカンマ区切り</p>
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
      <div className="space-y-1.5">
        <Label htmlFor="purchasedOn">購入日</Label>
        {mixed("purchasedOn") ? (
          <Input {...field("purchasedOn")} />
        ) : (
          <Input {...field("purchasedOn")} type="date" className="w-fit" />
        )}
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
