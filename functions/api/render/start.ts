import {
  checkRateLimit,
  isHexColor,
  isSameOrigin,
  isValidRepoSlug,
  json,
  readJsonBody,
  sanitizeShortText,
  verifyPasscode,
  type PagesContext,
} from "../../_shared/security";

const ALLOWED_PRESETS = new Set(["funky-dl-marauding", "fela-roy-ayers"]);
const ALLOWED_MOTIONS = new Set(["hook-push-in", "turntable-reveal", "steady-spin"]);

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin render dispatch blocked." }, 403);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);

  const rl = await checkRateLimit(request, env, "render-dispatch", 6, 300);
  if (!rl.allowed) {
    return json({ error: "Too many cloud render requests. Please wait a few minutes." }, 429);
  }

  const token = env.GITHUB_DISPATCH_TOKEN?.trim();
  const repo = env.GITHUB_REPO?.trim();
  if (!token || !isValidRepoSlug(repo)) {
    return json(
      {
        error: "GitHub Actions dispatch secrets are not configured yet.",
        hint: "Add GITHUB_DISPATCH_TOKEN and GITHUB_REPO in Cloudflare Dashboard > Pages > Settings > Variables and Secrets. Instant browser WebM export remains ready right now.",
      },
      503
    );
  }

  const parsed = await readJsonBody<{
    presetId?: string;
    aspectRatio?: string;
    motionPreset?: string;
    rpm?: number | string;
    artist?: string;
    title?: string;
    price?: string;
    condition?: string;
    cta?: string;
    accentHex?: string;
    redGlow?: number;
    showReflection?: boolean;
  }>(request, 20_000);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const d = parsed.data;
  const presetId = d.presetId && ALLOWED_PRESETS.has(d.presetId) ? d.presetId : "funky-dl-marauding";
  const aspectRatio = d.aspectRatio === "16:9" ? "16:9" : "9:16";
  const motionPreset = d.motionPreset && ALLOWED_MOTIONS.has(d.motionPreset) ? d.motionPreset : "hook-push-in";
  const rpm = String(d.rpm) === "45" ? "45" : "33.33";
  const artist = sanitizeShortText(d.artist, 60) || "Featured Artist";
  const title = sanitizeShortText(d.title, 60) || "Vinyl LP";
  const price = sanitizeShortText(d.price, 20) || "$42";
  const condition = sanitizeShortText(d.condition, 20) || "NM/NM";
  const cta = sanitizeShortText(d.cta, 32) || "DM to Claim";
  const accentHex = isHexColor(d.accentHex) ? d.accentHex : "#C92A37";
  const redGlow =
    typeof d.redGlow === "number" && Number.isFinite(d.redGlow)
      ? Math.max(0, Math.min(1.5, d.redGlow)).toFixed(2)
      : "1.00";
  const showReflection = d.showReflection === false ? "false" : "true";

  const jobId = `wx-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`;

  // Dispatch public GitHub Actions workflow using non-secret metadata inputs only
  const ghResp = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/render-promo.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "WaxStage-Studio-Cloudflare-Pages",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ref: "main",
        inputs: {
          job_id: jobId,
          preset_id: presetId,
          aspect_ratio: aspectRatio,
          motion_preset: motionPreset,
          rpm,
          artist,
          title,
          price,
          condition,
          cta,
          accent_hex: accentHex,
          red_glow: redGlow,
          show_reflection: showReflection,
        },
      }),
    }
  );

  if (!ghResp.ok) {
    const errText = await ghResp.text().catch(() => "");
    return json(
      {
        error: `GitHub Actions dispatch failed (HTTP ${ghResp.status}).`,
        hint: errText.slice(0, 220) || "Confirm render-promo.yml exists on main and token has actions:write permission.",
      },
      ghResp.status === 401 || ghResp.status === 403 ? 403 : 502
    );
  }

  if (env.DB) {
    await env.DB.prepare(
      `INSERT INTO render_jobs (job_id, preset_id, aspect_ratio, motion_preset, rpm, record_title, artist, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'queued')`
    )
      .bind(jobId, presetId, aspectRatio, motionPreset, rpm, title, artist)
      .run()
      .catch(() => null);
  }

  return json({ ok: true, jobId, status: "queued" }, 202);
}
