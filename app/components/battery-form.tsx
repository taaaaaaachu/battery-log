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

/** バッテリーの追加・編集フォーム。models は入力候補(既存の型番)。 */
export function BatteryForm({
  values,
  models,
  error,
  submitLabel,
}: {
  values?: Values;
  models: string[];
  error?: string;
  submitLabel: string;
}) {
  const navigation = useNavigation();
  return (
    <Form method="post" className="space-y-4">
      <input type="hidden" name="intent" value="save" />
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="name">名前</Label>
        <Input id="name" name="name" defaultValue={values?.name} placeholder="例: 1号" required maxLength={50} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="model">型番</Label>
          <Input id="model" name="model" defaultValue={values?.model} placeholder="例: NP-FZ100" list="models" maxLength={50} />
          <datalist id="models">
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="device">対応機器</Label>
          <Input id="device" name="device" defaultValue={values?.device} placeholder="例: α7 IV, α7C" maxLength={200} />
          <p className="text-xs text-muted-foreground">複数あるときはカンマ区切り</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="maxCycles">寿命の目安(回)</Label>
          <Input id="maxCycles" name="maxCycles" type="number" min={1} defaultValue={values?.maxCycles ?? ""} placeholder="例: 500" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="initialCount">これまでの充電回数</Label>
          <Input id="initialCount" name="initialCount" type="number" min={0} defaultValue={values?.initialCount ?? 0} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="purchasedOn">購入日</Label>
        <Input id="purchasedOn" name="purchasedOn" type="date" defaultValue={values?.purchasedOn ?? ""} className="w-fit" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="note">メモ</Label>
        <Textarea id="note" name="note" defaultValue={values?.note} placeholder="例: 純正 / 互換" maxLength={1000} />
      </div>
      <Button type="submit" disabled={navigation.state !== "idle"}>
        {submitLabel}
      </Button>
    </Form>
  );
}
