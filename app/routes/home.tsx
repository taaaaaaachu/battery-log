import { Button } from "~/components/ui/button";

export const meta = () => [{ title: "Battery Log" }];

export default function Home() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">バッテリー</h1>
      <p className="text-muted-foreground">ここにバッテリーの一覧が入ります(作成中)</p>
      <Button>充電した</Button>
    </div>
  );
}
