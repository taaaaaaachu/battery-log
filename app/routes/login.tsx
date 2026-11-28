import { KeyRound } from "lucide-react";
import { useState } from "react";
import { data, Form, Link, redirect, useNavigation, useSearchParams } from "react-router";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Separator } from "~/components/ui/separator";
import { isPasskeyCancel, loginWithPasskey } from "~/lib/passkey";
import { safeNext } from "~/lib/safe-next";
import { verifyCredentials } from "~/lib/server/auth";
import { isAuthRateLimited, recordAuthFailure, resetUserAuthRateLimit } from "~/lib/server/authRateLimit";
import { getDb } from "~/lib/server/db";
import { clientIp } from "~/lib/server/http";
import { countUsers } from "~/lib/server/invites";
import { logIn, userContext } from "~/lib/server/session";
import type { Route } from "./+types/login";

export const meta = () => [{ title: "ログイン | Battery Log" }];

export function loader({ request, context }: Route.LoaderArgs) {
  if (context.get(userContext)) throw redirect(safeNext(new URL(request.url).searchParams.get("next")));
  // まだ誰も登録していなければ、最初の登録へ案内する。
  if (countUsers(getDb()) === 0) throw redirect("/register");
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  const db = getDb();
  const ip = clientIp(request);
  const failed = () => data({ username, error: "ユーザー名またはパスワードが違います。" }, { status: 401 });

  if (isAuthRateLimited(username, ip, db)) return failed();
  const user = await verifyCredentials(db, username, password);
  if (!user) {
    recordAuthFailure(username, ip, db);
    return failed();
  }
  resetUserAuthRateLimit(user.username, db);
  return logIn(db, request, user.id, safeNext(new URL(request.url).searchParams.get("next")));
}

export default function Login({ actionData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const error = passkeyError ?? actionData?.error;

  async function onPasskey() {
    setPasskeyError(null);
    try {
      await loginWithPasskey();
      location.href = safeNext(params.get("next"));
    } catch (err) {
      if (!isPasskeyCancel(err)) setPasskeyError((err as Error).message);
    }
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center p-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Battery Log</CardTitle>
          <CardDescription>ログインしてください</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type="button" className="w-full" onClick={onPasskey}>
            <KeyRound /> パスキーでログイン
          </Button>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Separator className="flex-1" /> またはパスワードで <Separator className="flex-1" />
          </div>
          <Form method="post" className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="username">ユーザー名</Label>
              <Input
                id="username"
                name="username"
                autoComplete="username"
                defaultValue={actionData?.username}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">パスワード</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            <Button type="submit" variant="outline" className="w-full" disabled={navigation.state !== "idle"}>
              ログイン
            </Button>
          </Form>
          <p className="text-center text-sm text-muted-foreground">
            招待コードをお持ちの方は{" "}
            <Link to="/register" className="underline">
              新規登録
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
