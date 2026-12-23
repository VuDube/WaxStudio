import { isValidRepoSlug, json, type PagesContext } from "../_shared/security";

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  return json({
    ok: true,
    platform: "cloudflare-pages-functions",
    bindings: {
      d1: Boolean(env.DB),
      ai: Boolean(env.AI),
      kv: Boolean(env.RL),
      githubDispatch: Boolean(env.GITHUB_DISPATCH_TOKEN && isValidRepoSlug(env.GITHUB_REPO)),
    },
    passcodeRequired: Boolean(env.STUDIO_PASSCODE && env.STUDIO_PASSCODE.trim().length > 0),
    r2Used: false,
  });
}
