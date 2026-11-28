import { redirect } from "react-router";
import { invalidateSession } from "~/lib/server/auth";
import { getDb } from "~/lib/server/db";
import { readCookie } from "~/lib/server/http";
import { clearSessionCookie, SESSION_COOKIE } from "~/lib/server/session";
import type { Route } from "./+types/logout";

export async function action({ request }: Route.ActionArgs) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) invalidateSession(getDb(), token);
  return redirect("/login", { headers: { "Set-Cookie": clearSessionCookie(request) } });
}

export const loader = () => redirect("/");
