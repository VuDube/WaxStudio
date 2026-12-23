import {
  checkRateLimit,
  isHexColor,
  isSameOrigin,
  json,
  readJsonBody,
  sanitizeShortText,
  verifyPasscode,
  type PagesContext,
} from "../../_shared/security";

const MODEL_ID = "@cf/google/gemma-4-26b-a4b-it";

interface CopySuggestion {
  headline: string;
  hook: string;
  cta: string;
  caption: string;
  hashtags: string[];
  accentHex: string;
  badgeHex: string;
  textHex: string;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin request blocked." }, 403);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);

  const rl = await checkRateLimit(request, env, "workers-ai", 20, 60);
  if (!rl.allowed) return json({ error: "Daily/minute rate limit reached. Please pause briefly." }, 429);

  if (!env.AI) {
    return json(
      {
        error: "Cloudflare Workers AI binding (AI) is not attached yet.",
        hint: "Attach the free Workers AI binding named AI in Cloudflare Dashboard > Pages > Settings > Bindings (no credit card required, 10,000 Neurons/day).",
      },
      503
    );
  }

  const parsed = await readJsonBody<{
    prompt?: string;
    artist?: string;
    title?: string;
    price?: string;
    condition?: string;
  }>(request, 20_000);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const vibe = sanitizeShortText(parsed.data.prompt, 240) || "Late-night crate-digging vinyl drop";
  const artist = sanitizeShortText(parsed.data.artist, 80) || "Featured Artist";
  const title = sanitizeShortText(parsed.data.title, 80) || "Collector LP";
  const price = sanitizeShortText(parsed.data.price, 24) || "$40";
  const condition = sanitizeShortText(parsed.data.condition, 24) || "NM/NM";

  const systemPrompt =
    "You are a concise social media vinyl shop copywriter. Respond with ONLY valid JSON matching keys: headline (max 4 words), hook (max 10 words), cta (max 4 words), caption (max 22 words), hashtags (array of 4 short hashtags), accentHex (6-digit hex matching darkroom crimson/gold/amber/ivory aesthetic), badgeHex (6-digit hex), textHex (#FFFFFF or #0C0D10). No markdown fences.";

  const userPrompt = `Record: ${artist} - ${title} (${condition}, ${price}). Direction: ${vibe}`;

  try {
    const result = (await env.AI.run(MODEL_ID, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 260,
      temperature: 0.5,
    })) as {
      response?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };

    const rawText =
      typeof result?.response === "string"
        ? result.response
        : typeof result?.choices?.[0]?.message?.content === "string"
        ? result.choices[0].message.content
        : "";
    const obj = extractJsonObject(rawText);
    if (!obj) {
      return json({ error: "Workers AI returned an unparseable response. Please try again." }, 502);
    }

    const suggestion: CopySuggestion = {
      headline: sanitizeShortText(obj.headline, 36) || "FRESH VINYL DROP",
      hook: sanitizeShortText(obj.hook, 72) || `${artist} · ${condition} Pressing`,
      cta: sanitizeShortText(obj.cta, 28) || "DM to Claim",
      caption:
        sanitizeShortText(obj.caption, 180) ||
        `${artist} — ${title} (${condition}) available now for ${price}. Ships tracked.`,
      hashtags: Array.isArray(obj.hashtags)
        ? obj.hashtags
            .filter((h): h is string => typeof h === "string")
            .slice(0, 6)
            .map((h) => (h.startsWith("#") ? h.slice(0, 28) : `#${h.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 27)}`))
        : ["#vinylforsale", "#vinylcommunity", "#nowspinning", "#cratedigging"],
      accentHex: isHexColor(obj.accentHex) ? obj.accentHex : "#C92A37",
      badgeHex: isHexColor(obj.badgeHex) ? obj.badgeHex : "#C92A37",
      textHex: isHexColor(obj.textHex) ? obj.textHex : "#FFFFFF",
    };

    return json({ ok: true, model: MODEL_ID, suggestion });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Workers AI call failed.";
    const status = msg.toLowerCase().includes("limit") || msg.includes("429") ? 429 : 500;
    return json(
      {
        error: msg,
        hint: status === 429 ? "Free 10,000 Neurons/day limit resets at 00:00 UTC." : undefined,
      },
      status
    );
  }
}
