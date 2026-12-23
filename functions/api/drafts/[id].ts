import {
  checkRateLimit,
  isSameOrigin,
  json,
  verifyPasscode,
  type PagesContext,
} from "../../_shared/security";

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env, params } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin delete blocked." }, 403);
  if (!env.DB) return json({ error: "D1 database binding (DB) is not configured yet." }, 503);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);

  const rl = await checkRateLimit(request, env, "drafts-write", 30, 60);
  if (!rl.allowed) return json({ error: "Rate limit exceeded. Try again in a minute." }, 429);

  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  if (!rawId || !/^[A-Za-z0-9_-]{1,80}$/.test(rawId)) {
    return json({ error: "Invalid draft ID." }, 400);
  }

  try {
    await env.DB.prepare("DELETE FROM drafts WHERE id = ?1").bind(rawId).run();
    return json({ ok: true, deletedId: rawId });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Failed to delete draft." }, 500);
  }
}
