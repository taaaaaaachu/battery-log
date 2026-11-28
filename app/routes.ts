import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

export default [
  layout("routes/_app.tsx", [
    index("routes/home.tsx"),
    route("batteries/new", "routes/batteries.new.tsx"),
    route("batteries/bulk", "routes/batteries.bulk.tsx"),
    route("batteries/:id", "routes/batteries.$id.tsx"),
    route("account", "routes/account.tsx"),
    route("labels", "routes/labels.tsx"),
    route("archive", "routes/archive.tsx"),
  ]),
  // QR を読んだときの画面。ログインしていなくても開ける。
  route("q/:token", "routes/q.$token.tsx"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("logout", "routes/logout.ts"),
  ...prefix("api/passkey", [
    route("auth/options", "routes/api/passkey.auth.options.ts"),
    route("login", "routes/api/passkey.login.ts"),
    route("register/options", "routes/api/passkey.register.options.ts"),
    route("register/verify", "routes/api/passkey.register.verify.ts"),
  ]),
] satisfies RouteConfig;
