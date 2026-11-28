import { Button } from "~/components/ui/button";
import type { Route } from "./+types/home";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Battery Log" }];
}

export default function Home() {
  return (
    <main className="mx-auto max-w-xl p-6 space-y-4">
      <h1 className="text-2xl font-bold">Battery Log</h1>
      <p className="text-muted-foreground">バッテリーの充電回数を記録するアプリ(作成中)</p>
      <Button>充電した</Button>
    </main>
  );
}
