import {
  checkRateLimit,
  isSameOrigin,
  json,
  readJsonBody,
  sanitizeShortText,
  verifyPasscode,
  type PagesContext,
} from "../_shared/security";

const DAILY_LIMIT = 50;
const MODEL_CREDITS = {
  "veo-3.1-lite": 10,
  "omni-flash-1.2": 15,
} as const;

type FlowModelId = keyof typeof MODEL_CREDITS;

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function isPeakUtcWindow(): boolean {
  const hour = new Date().getUTCHours();
  return hour >= 14 && hour < 17;
}

interface CreditRow {
  id: string;
  utc_date: string;
  model: FlowModelId;
  credits: number;
  note: string;
  created_at: string;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin read blocked." }, 403);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);
  const utcDate = getUtcDateKey();
  const peakWindow = isPeakUtcWindow();
  if (!env.DB) {
    return json({
      configured: false,
      utcDate,
      dailyLimit: DAILY_LIMIT,
      used: 0,
      remaining: DAILY_LIMIT,
      peakWindow,
      entries: [],
    });
  }

  try {
    const { results } = await env.DB.prepare(
      "SELECT id, utc_date, model, credits, note, created_at FROM flow_credits WHERE utc_date = ?1 ORDER BY created_at DESC LIMIT 25"
    )
      .bind(utcDate)
      .all<CreditRow>();

    const used = results.reduce((sum, r) => sum + Number(r.credits || 0), 0);
    return json({
      configured: true,
      utcDate,
      dailyLimit: DAILY_LIMIT,
      used,
      remaining: Math.max(0, DAILY_LIMIT - used),
      peakWindow,
      entries: results.map((r) => ({
        id: r.id,
        utcDate: r.utc_date,
        model: r.model,
        credits: r.credits,
        note: r.note,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Failed to load Flow credit ledger." }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin write blocked." }, 403);
  if (!env.DB) return json({ error: "D1 database binding (DB) is not configured yet." }, 503);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);

  const rl = await checkRateLimit(request, env, "flow-credits", 40, 60);
  if (!rl.allowed) return json({ error: "Rate limit exceeded." }, 429);

  const parsed = await readJsonBody<{ model?: string; note?: string; credits?: number }>(request, 10_000);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const modelRaw = parsed.data.model;
  if (modelRaw !== "veo-3.1-lite" && modelRaw !== "omni-flash-1.2") {
    return json({ error: "Unsupported Google Flow model. Use veo-3.1-lite or omni-flash-1.2." }, 400);
  }

  const defaultCost = MODEL_CREDITS[modelRaw];
  const credits =
    typeof parsed.data.credits === "number" &&
    Number.isInteger(parsed.data.credits) &&
    parsed.data.credits > 0 &&
    parsed.data.credits <= DAILY_LIMIT
      ? parsed.data.credits
      : defaultCost;

  const utcDate = getUtcDateKey();
  const id = `fc-${crypto.randomUUID()}`;
  const note = sanitizeShortText(parsed.data.note, 80);

  try {
    await env.DB.prepare(
      "INSERT INTO flow_credits (id, utc_date, model, credits, note) VALUES (?1, ?2, ?3, ?4, ?5)"
    )
      .bind(id, utcDate, modelRaw, credits, note)
      .run();

    return onRequestGet(context);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Failed to log Flow credit spend." }, 500);
  }
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin delete blocked." }, 403);
  if (!env.DB) return json({ error: "D1 database binding (DB) is not configured yet." }, 503);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);

  const url = new URL(request.url);
  const entryId = url.searchParams.get("id");
  const utcDate = getUtcDateKey();

  try {
    if (entryId && /^[A-Za-z0-9_-]{1,80}$/.test(entryId)) {
      await env.DB.prepare("DELETE FROM flow_credits WHERE id = ?1").bind(entryId).run();
    } else {
      await env.DB.prepare("DELETE FROM flow_credits WHERE utc_date = ?1").bind(utcDate).run();
    }
    return onRequestGet(context);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Failed to reset Flow credits." }, 500);
  }
}
