import { KeyRound } from "lucide-react";
import { useRef, useState } from "react";
import { data, Form, Link, redirect, useNavigation, useSearchParams } from "react-router";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { isPasskeyCancel, signupWithPasskey } from "~/lib/passkey";
import { hashPassword, validatePassword, validateUsername } from "~/lib/server/auth";
import { getDb } from "~/lib/server/db";
import { countUsers, REGISTER_ERROR_MESSAGES, registerUser } from "~/lib/server/invites";
import { logIn, userContext } from "~/lib/server/session";
import type { Route } from "./+types/register";

export const meta = () => [{ title: "新規登録 | Battery Log" }];

export function loader({ context }: Route.LoaderArgs) {
  if (context.get(userContext)) throw redirect("/");
  // ユーザーが 0 人のときだけ招待コードなしで登録できる(その人が管理者になる)。
  return { requireInvite: countUsers(getDb()) > 0 };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  const inviteCode = String(form.get("invite") ?? "").trim();
  const db = getDb();
  const fail = (status: number, error: string) => data({ username, error }, { status });

  const err = validateUsername(username) ?? validatePassword(password);
  if (err) return fail(400, err);
  const requireInvite = countUsers(db) > 0;
  if (requireInvite && !inviteCode) return fail(400, REGISTER_ERROR_MESSAGES.invite_required);

  const result = registerUser(db, { username, passwordHash: await hashPassword(password), requireInvite, inviteCode });
  if (!result.ok) return fail(result.error === "username_taken" ? 409 : 400, REGISTER_ERROR_MESSAGES[result.error]);
  return logIn(db, request, result.user.id);
}

export default function Register({ loaderData, actionData }: Route.ComponentProps) {
  const { requireInvite } = loaderData;
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const formRef = useRef<HTMLFormElement>(null);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const error = passkeyError ?? actionData?.error;

  async function onPasskey() {
    if (!formRef.current) return;
    const form = new FormData(formRef.current);
    setPasskeyError(null);
    try {
      await signupWithPasskey({
        username: String(form.get("username") ?? ""),
        invite: String(form.get("invite") ?? ""),
      });
      location.href = "/";
    } catch (err) {
      if (!isPasskeyCancel(err)) setPasskeyError((err as Error).message);
    }
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center p-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">新規登録</CardTitle>
          <CardDescription>
            {requireInvite
              ? "管理者から受け取った招待コードを入力してください"
              : "最初のユーザーとして登録します(管理者になります)"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Form method="post" ref={formRef} className="space-y-3">
            {requireInvite && (
              <div className="space-y-1.5">
                <Label htmlFor="invite">招待コード</Label>
                <Input
                  id="invite"
                  name="invite"
                  defaultValue={params.get("invite") ?? ""}
                  autoComplete="off"
                  required
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="username">ユーザー名</Label>
              <Input
                id="username"
                name="username"
                autoComplete="username"
                defaultValue={actionData?.username}
                required
              />
              <p className="text-xs text-muted-foreground">3〜32文字の英数字と _ . -</p>
            </div>
            <Button type="button" className="w-full" onClick={onPasskey}>
              <KeyRound /> パスキーで登録
            </Button>
            <div className="space-y-1.5 pt-2">
              <Label htmlFor="password">パスワードで登録する場合</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="8文字以上"
              />
            </div>
            <Button type="submit" variant="outline" className="w-full" disabled={navigation.state !== "idle"}>
              パスワードで登録
            </Button>
          </Form>
          {requireInvite && (
            <p className="text-center text-sm text-muted-foreground">
              登録済みの方は{" "}
              <Link to="/login" className="underline">
                ログイン
              </Link>
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
