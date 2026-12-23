export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface WorkersAiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface Env {
  DB?: D1Database;
  RL?: KVNamespace;
  AI?: WorkersAiBinding;
  GITHUB_DISPATCH_TOKEN?: string;
  GITHUB_REPO?: string;
  STUDIO_PASSCODE?: string;
}

export interface PagesContext<E = Env> {
  request: Request;
  env: E;
  params: Record<string, string | string[]>;
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return true; // Non-browser curl/health checks omit Origin
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    return originUrl.host === reqUrl.host;
  } catch {
    return false;
  }
}

// Constant-time string comparison using Web Crypto SHA-256 digest equality
export async function verifyPasscode(request: Request, env: Env): Promise<boolean> {
  const expected = env.STUDIO_PASSCODE?.trim();
  if (!expected) return true; // Passcode optional until configured in Cloudflare Dashboard
  const provided = (request.headers.get("X-Studio-Passcode") || "").trim();
  if (!provided) return false;

  const enc = new TextEncoder();
  const [aBuf, bBuf] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(provided)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const a = new Uint8Array(aBuf);
  const b = new Uint8Array(bBuf);
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

// Lightweight KV fixed-window rate limiter (fail-open if KV binding isn't attached yet)
export async function checkRateLimit(
  request: Request,
  env: Env,
  bucket: string,
  maxPerWindow: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  if (!env.RL) return { allowed: true, remaining: maxPerWindow };
  const ip = request.headers.get("CF-Connecting-IP") || "anon";
  const slot = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `rl:${bucket}:${ip}:${slot}`;
  const currentRaw = await env.RL.get(key);
  const current = currentRaw ? Number(currentRaw) || 0 : 0;
  if (current >= maxPerWindow) {
    return { allowed: false, remaining: 0 };
  }
  await env.RL.put(key, String(current + 1), { expirationTtl: windowSeconds + 30 });
  return { allowed: true, remaining: Math.max(0, maxPerWindow - current - 1) };
}

export function isValidRepoSlug(slug: string | undefined): slug is string {
  return Boolean(slug && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug.trim()));
}

export function sanitizeShortText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\r\n\t]/g, " ").trim().slice(0, maxLen);
}

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export async function readJsonBody<T = Record<string, unknown>>(
  request: Request,
  maxBytes = 250_000
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const lenHeader = request.headers.get("Content-Length");
  if (lenHeader && Number(lenHeader) > maxBytes) {
    return { ok: false, error: `Request payload exceeds ${Math.round(maxBytes / 1000)} KB limit.` };
  }
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > maxBytes) {
      return { ok: false, error: `Request payload exceeds ${Math.round(maxBytes / 1000)} KB limit.` };
    }
    return { ok: true, data: JSON.parse(raw) as T };
  } catch {
    return { ok: false, error: "Invalid JSON request body." };
  }
}
