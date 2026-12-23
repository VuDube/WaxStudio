import {
  checkRateLimit,
  isSameOrigin,
  isValidRepoSlug,
  json,
  verifyPasscode,
  type PagesContext,
} from "../../_shared/security";

interface GhRun {
  id: number;
  status: string;
  conclusion: string | null;
  display_title?: string;
  name?: string;
  html_url: string;
  created_at: string;
}

interface GhArtifact {
  id: number;
  name: string;
  expired: boolean;
  size_in_bytes: number;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin status request blocked." }, 403);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);

  const rl = await checkRateLimit(request, env, "render-status", 150, 300);
  if (!rl.allowed) return json({ error: "Rate limit exceeded while polling render status." }, 429);

  const token = env.GITHUB_DISPATCH_TOKEN?.trim();
  const repo = env.GITHUB_REPO?.trim();
  if (!token || !isValidRepoSlug(repo)) {
    return json({ error: "GitHub Actions dispatch secrets are not configured yet." }, 503);
  }

  const url = new URL(request.url);
  const jobId = (url.searchParams.get("jobId") || "").trim();
  if (!/^wx-[a-z0-9-]+$/i.test(jobId)) {
    return json({ error: "Invalid jobId parameter." }, 400);
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "WaxStage-Studio-Cloudflare-Pages",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  try {
    // Match workflow run by run-name containing jobId
    const runsResp = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/render-promo.yml/runs?per_page=15`,
      { headers }
    );
    if (!runsResp.ok) {
      return json({ error: `Failed to query GitHub Actions runs (HTTP ${runsResp.status}).` }, 502);
    }

    const runsData = (await runsResp.json()) as { workflow_runs?: GhRun[] };
    const matched = (runsData.workflow_runs || []).find(
      (r) => (r.display_title || "").includes(jobId) || (r.name || "").includes(jobId)
    );

    if (!matched) {
      return json({ jobId, status: "queued", artifact: null });
    }

    let mappedStatus: "queued" | "in_progress" | "completed" | "failed" = "queued";
    if (matched.status === "in_progress") mappedStatus = "in_progress";
    if (matched.status === "completed") {
      mappedStatus = matched.conclusion === "success" ? "completed" : "failed";
    }

    let artifact: { id: number; name: string; sizeBytes: number; downloadPath: string } | null = null;
    if (mappedStatus === "completed") {
      const artResp = await fetch(
        `https://api.github.com/repos/${repo}/actions/runs/${matched.id}/artifacts`,
        { headers }
      );
      if (artResp.ok) {
        const artData = (await artResp.json()) as { artifacts?: GhArtifact[] };
        const found = (artData.artifacts || []).find(
          (a) => !a.expired && a.name.includes(jobId)
        );
        if (found) {
          artifact = {
            id: found.id,
            name: found.name,
            sizeBytes: found.size_in_bytes,
            downloadPath: `/api/render/download?artifactId=${found.id}`,
          };
        }
      }
    }

    if (env.DB) {
      await env.DB.prepare(
        `UPDATE render_jobs
         SET status = ?1, github_run_id = ?2, artifact_id = ?3, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE job_id = ?4`
      )
        .bind(mappedStatus, matched.id, artifact?.id ?? null, jobId)
        .run()
        .catch(() => null);
    }

    return json({
      jobId,
      status: mappedStatus,
      runUrl: matched.html_url,
      artifact,
      errorMessage: mappedStatus === "failed" ? `GitHub workflow ended with: ${matched.conclusion}` : null,
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Status polling failed." }, 500);
  }
}
