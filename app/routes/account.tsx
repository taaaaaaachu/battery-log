import { useState } from "react";
import { data, Form, useRevalidator } from "react-router";
import { KeyRound, Plus, Trash2 } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { addPasskey, isPasskeyCancel } from "~/lib/passkey";
import { isRecentlyVerified } from "~/lib/server/auth";
import { deletePasskey, getCredentialSummary } from "~/lib/server/credentials";
import { getDb } from "~/lib/server/db";
import { createInvite, listInvites } from "~/lib/server/invites";
import { getStaleDays, setStaleDays } from "~/lib/server/batteries";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { currentUser } from "~/lib/server/session";
import type { Route } from "./+types/account";

export const meta = () => [{ title: "アカウント | Battery Log" }];

const dateTime = (ms: number) => new Date(ms).toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" });

export function loader({ context }: Route.LoaderArgs) {
  const user = currentUser(context);
  const db = getDb();
  return {
    user: { username: user.username, isAdmin: user.isAdmin },
    credentials: getCredentialSummary(db, user.id),
    canChangeCredentials: isRecentlyVerified(user.verifiedAt),
    invites: user.isAdmin ? listInvites(db) : [],
    staleDays: getStaleDays(db, user.id),
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const user = currentUser(context);
  const db = getDb();
  const form = await request.formData();
  switch (form.get("intent")) {
    case "delete-passkey": {
      if (!isRecentlyVerified(user.verifiedAt)) return data({ error: "パスキーを削除するには、ログインし直してください。" }, { status: 403 });
      const r = deletePasskey(db, user.id, String(form.get("id")), user.sessionId);
      if (!r.ok && r.error === "last_credential") return data({ error: "最後のログイン方法は削除できません。" }, { status: 400 });
      return null;
    }
    case "stale-days": {
      const days = Number(form.get("staleDays") || 0);
      if (!Number.isInteger(days) || days < 0 || days > 3650) return data({ error: "日数は0〜3650の整数で入力してください。" }, { status: 400 });
      setStaleDays(db, user.id, days);
      return null;
    }
    case "create-invite": {
      if (!user.isAdmin) throw new Response("権限がありません。", { status: 403 });
      createInvite(db, user.id);
      return null;
    }
  }
  throw new Response("不明な操作です。", { status: 400 });
}

const INVITE_STATE_LABEL = { active: "有効", used: "使用済み", expired: "期限切れ" } as const;

export default function Account({ loaderData, actionData }: Route.ComponentProps) {
  const { user, credentials, canChangeCredentials, invites, staleDays } = loaderData;
  const revalidator = useRevalidator();
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const error = passkeyError ?? actionData?.error;

  async function onAddPasskey() {
    setPasskeyError(null);
    try {
      await addPasskey("");
      await revalidator.revalidate();
    } catch (err) {
      if (!isPasskeyCancel(err)) setPasskeyError((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">アカウント</h1>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>長く充電していない警告</CardTitle>
          <CardDescription>最後に充電してからこの日数がたつと、一覧で知らせます。0 にすると知らせません。</CardDescription>
        </CardHeader>
        <CardContent>
          <Form method="post" className="flex items-end gap-2">
            <input type="hidden" name="intent" value="stale-days" />
            <div className="space-y-1.5">
              <Label htmlFor="staleDays">日数</Label>
              <Input id="staleDays" name="staleDays" type="number" min={0} max={3650} defaultValue={staleDays} className="w-28" key={staleDays} />
            </div>
            <Button type="submit" variant="outline">保存</Button>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>パスキー</CardTitle>
          <CardDescription>
            {canChangeCredentials
              ? "この端末のパスキーを追加すると、次からパスワードなしでログインできます。"
              : "パスキーの追加・削除は、ログインしてから5分以内に行えます。ログインし直してください。"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {credentials.passkeys.length === 0 && <p className="text-sm text-muted-foreground">まだ登録していません。</p>}
          {credentials.passkeys.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-md border p-3">
              <KeyRound className="size-4 text-muted-foreground" />
              <div className="flex-1 text-sm">
                <div className="font-medium">{p.name}</div>
                <div className="text-muted-foreground">
                  登録 {dateTime(p.createdAt)}
                  {p.lastUsedAt && ` ・ 最終使用 ${dateTime(p.lastUsedAt)}`}
                </div>
              </div>
              <Form method="post">
                <input type="hidden" name="intent" value="delete-passkey" />
                <input type="hidden" name="id" value={p.id} />
                <Button type="submit" variant="ghost" size="icon" aria-label="削除" disabled={!canChangeCredentials}>
                  <Trash2 />
                </Button>
              </Form>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={onAddPasskey} disabled={!canChangeCredentials}>
            <Plus /> この端末のパスキーを追加
          </Button>
        </CardContent>
      </Card>

      {user.isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>招待コード</CardTitle>
            <CardDescription>新しい人に登録してもらうためのコードです。1回限り・7日間有効です。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {invites.map((inv) => (
              <div key={inv.id} className="flex items-center gap-3 rounded-md border p-3 text-sm">
                <code className="font-mono text-base tracking-wider">{inv.code}</code>
                <span className="ml-auto text-muted-foreground">
                  {INVITE_STATE_LABEL[inv.state]}
                  {inv.invitee && `(${inv.invitee})`}
                </span>
              </div>
            ))}
            <Form method="post">
              <input type="hidden" name="intent" value="create-invite" />
              <Button type="submit" variant="outline">
                <Plus /> 招待コードを発行
              </Button>
            </Form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
