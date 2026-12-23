import { isSameOrigin, isValidRepoSlug, json, verifyPasscode, type PagesContext } from "../../_shared/security";

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isSameOrigin(request)) return json({ error: "Cross-origin download blocked." }, 403);
  if (!(await verifyPasscode(request, env))) return json({ error: "Valid studio passcode required." }, 401);

  const token = env.GITHUB_DISPATCH_TOKEN?.trim();
  const repo = env.GITHUB_REPO?.trim();
  if (!token || !isValidRepoSlug(repo)) {
    return json({ error: "GitHub Actions dispatch secrets are not configured." }, 503);
  }

  const url = new URL(request.url);
  const artifactId = (url.searchParams.get("artifactId") || "").trim();
  if (!/^[0-9]{1,20}$/.test(artifactId)) {
    return json({ error: "Invalid artifactId parameter." }, 400);
  }

  // Strictly fetch from allowlisted api.github.com artifact endpoint so token never leaves server
  const ghResp = await fetch(
    `https://api.github.com/repos/${repo}/actions/artifacts/${artifactId}/zip`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "WaxStage-Studio-Cloudflare-Pages",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      redirect: "manual",
    }
  );

  let finalResp = ghResp;
  if (ghResp.status >= 300 && ghResp.status < 400) {
    const location = ghResp.headers.get("Location");
    if (!location) {
      return json({ error: "GitHub artifact redirect missing Location header." }, 502);
    }
    let parsedLoc: URL;
    try {
      parsedLoc = new URL(location);
    } catch {
      return json({ error: "Invalid artifact redirect URL." }, 502);
    }
    if (parsedLoc.protocol !== "https:") {
      return json({ error: "Blocked insecure artifact redirect protocol." }, 502);
    }
    // Fetch signed blob URL WITHOUT Authorization header
    finalResp = await fetch(parsedLoc.toString(), { method: "GET" });
  }

  if (!finalResp.ok || !finalResp.body) {
    return json(
      {
        error: `Artifact download failed (HTTP ${finalResp.status}).`,
        hint: "Artifacts expire automatically after 24 hours (retention-days: 1).",
      },
      finalResp.status === 410 || finalResp.status === 404 ? 404 : 502
    );
  }

  return new Response(finalResp.body, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="waxstage-promo-${artifactId}.zip"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
