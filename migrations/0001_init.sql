-- WaxStage Studio — Cloudflare D1 Initial Schema (Zero-Cost Free Tier)
-- Run this once in the Cloudflare Dashboard: Workers & Pages > D1 > waxstage-db > Console

CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  preset_id TEXT NOT NULL,
  record_title TEXT NOT NULL,
  artist TEXT NOT NULL,
  price TEXT NOT NULL DEFAULT '',
  condition TEXT NOT NULL DEFAULT '',
  cta TEXT NOT NULL DEFAULT '',
  settings_json TEXT NOT NULL,
  svg_template_id TEXT NOT NULL,
  svg_markup TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_drafts_updated_at ON drafts (updated_at DESC);

CREATE TABLE IF NOT EXISTS flow_credits (
  id TEXT PRIMARY KEY,
  utc_date TEXT NOT NULL,
  model TEXT NOT NULL CHECK (model IN ('veo-3.1-lite', 'omni-flash-1.2')),
  credits INTEGER NOT NULL CHECK (credits > 0 AND credits <= 50),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_flow_credits_utc_date ON flow_credits (utc_date, created_at DESC);

CREATE TABLE IF NOT EXISTS render_jobs (
  job_id TEXT PRIMARY KEY,
  preset_id TEXT NOT NULL,
  aspect_ratio TEXT NOT NULL CHECK (aspect_ratio IN ('9:16', '16:9')),
  motion_preset TEXT NOT NULL CHECK (motion_preset IN ('hook-push-in', 'turntable-reveal', 'steady-spin')),
  rpm TEXT NOT NULL CHECK (rpm IN ('33.33', '45')),
  record_title TEXT NOT NULL,
  artist TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'in_progress', 'completed', 'failed')),
  github_run_id INTEGER,
  artifact_id INTEGER,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_render_jobs_created_at ON render_jobs (created_at DESC);
