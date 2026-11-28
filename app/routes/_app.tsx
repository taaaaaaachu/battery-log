import { Form, Link, Outlet } from "react-router";
import { Battery, LogOut, UserRound } from "lucide-react";
import { Button } from "~/components/ui/button";
import { currentUser, requireUserMiddleware } from "~/lib/server/session";
import type { Route } from "./+types/_app";

/** ログイン後の画面の枠。未ログインなら /login へ。 */
export const middleware: Route.MiddlewareFunction[] = [requireUserMiddleware];

export function loader({ context }: Route.LoaderArgs) {
  return { username: currentUser(context).username };
}

export default function AppLayout({ loaderData }: Route.ComponentProps) {
  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-10 border-b print:hidden bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <Battery className="size-5" /> Battery Log
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <Button asChild variant="ghost" size="sm">
              <Link to="/account">
                <UserRound /> {loaderData.username}
              </Link>
            </Button>
            <Form method="post" action="/logout">
              <Button type="submit" variant="ghost" size="icon" aria-label="ログアウト">
                <LogOut />
              </Button>
            </Form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl p-4">
        <Outlet />
      </main>
    </div>
  );
}
