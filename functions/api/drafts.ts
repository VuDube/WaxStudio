import {
  checkRateLimit,
  isSameOrigin,
  json,
  readJsonBody,
  sanitizeShortText,
  verifyPasscode,
  type PagesContext,
} from "../_shared/security";

interface DraftRow {
  id: string;
  name: string;
  preset_id: string;
  record_title: string;
  artist: string;
  price: string;
  condition: string;
  cta: string;
  settings_json: string;
  svg_template_id: string;
  svg_markup: string;
  created_at: string;
  updated_at: string;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin read blocked." }, 403);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);
  if (!env.DB) {
    return json({ configured: false, drafts: [] }, 200);
  }
  try {
    const { results } = await env.DB.prepare(
      "SELECT id, name, preset_id, record_title, artist, price, condition, cta, settings_json, svg_template_id, svg_markup, created_at, updated_at FROM drafts ORDER BY updated_at DESC LIMIT 30"
    ).all<DraftRow>();

    const drafts = results.map((r) => {
      let settings: Record<string, unknown> = {};
      try {
        settings = JSON.parse(r.settings_json);
      } catch {
        settings = {};
      }
      return {
        id: r.id,
        savedAt: r.updated_at,
        name: r.name,
        presetId: r.preset_id,
        recordTitle: r.record_title,
        artist: r.artist,
        price: r.price,
        condition: r.condition,
        cta: r.cta,
        settings,
        svgTemplateId: r.svg_template_id,
        svgMarkup: r.svg_markup,
      };
    });

    return json({ configured: true, drafts });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Failed to load drafts from D1." }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin write blocked." }, 403);
  if (!env.DB) return json({ error: "D1 database binding (DB) is not configured yet." }, 503);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);

  const rl = await checkRateLimit(request, env, "drafts-write", 30, 60);
  if (!rl.allowed) return json({ error: "Rate limit exceeded. Try again in a minute." }, 429);

  const parsed = await readJsonBody<{
    id?: string;
    name?: string;
    presetId?: string;
    recordTitle?: string;
    artist?: string;
    price?: string;
    condition?: string;
    cta?: string;
    settings?: Record<string, unknown>;
    svgTemplateId?: string;
    svgMarkup?: string;
  }>(request, 120_000);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const body = parsed.data;
  const id = sanitizeShortText(body.id || `draft-${crypto.randomUUID()}`, 80);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return json({ error: "Invalid draft ID format." }, 400);

  const name = sanitizeShortText(body.name, 80) || "Untitled Vinyl Promo";
  const presetId = sanitizeShortText(body.presetId, 80) || "funky-dl-marauding";
  const recordTitle = sanitizeShortText(body.recordTitle, 100);
  const artist = sanitizeShortText(body.artist, 100);
  const price = sanitizeShortText(body.price, 24);
  const condition = sanitizeShortText(body.condition, 24);
  const cta = sanitizeShortText(body.cta, 48);
  const svgTemplateId = sanitizeShortText(body.svgTemplateId, 64) || "drop-alert-crimson";
  const svgMarkup = typeof body.svgMarkup === "string" ? body.svgMarkup.slice(0, 60_000) : "";
  const settingsJson = JSON.stringify(body.settings && typeof body.settings === "object" ? body.settings : {});

  try {
    await env.DB.prepare(
      `INSERT INTO drafts (id, name, preset_id, record_title, artist, price, condition, cta, settings_json, svg_template_id, svg_markup, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name,
         preset_id=excluded.preset_id,
         record_title=excluded.record_title,
         artist=excluded.artist,
         price=excluded.price,
         condition=excluded.condition,
         cta=excluded.cta,
         settings_json=excluded.settings_json,
         svg_template_id=excluded.svg_template_id,
         svg_markup=excluded.svg_markup,
         updated_at=strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
    )
      .bind(id, name, presetId, recordTitle, artist, price, condition, cta, settingsJson, svgTemplateId, svgMarkup)
      .run();

    return json({ ok: true, id }, 201);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Failed to save draft in D1." }, 500);
  }
}
