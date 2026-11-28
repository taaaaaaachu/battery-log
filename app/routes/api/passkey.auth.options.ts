import { authenticationOptions, saveChallenge } from "~/lib/server/webauthn";
import type { Route } from "./+types/passkey.auth.options";

/** パスキーでのログインの開始。 */
export async function action({ request }: Route.ActionArgs) {
  const opts = await authenticationOptions(request);
  return Response.json(opts, { headers: { "Set-Cookie": saveChallenge(request, "auth", opts.challenge) } });
}
