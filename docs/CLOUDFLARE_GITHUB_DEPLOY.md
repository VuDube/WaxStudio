# WaxStage Studio — Zero-Cost Cloudflare Pages Functions + Public GitHub Deployment Guide

This guide requires **zero credit card**, **zero Cloudflare R2**, **zero VPS**, and **zero terminal/CLI commands**.

---

## 1. Create & Link Your Public GitHub Repository

1. Push this repository to a **public GitHub repository** (e.g., `yourusername/waxstage-studio`).
   - Public repositories receive **unlimited free standard Linux x64 GitHub Actions minutes**.
   - Confirm **Actions** are enabled under **Repository → Settings → Actions → General**.
2. Never commit `.dev.vars`, real `.env` files, personal Google cookies, or private customer photos to this public repository.

---

## 2. Create Free Cloudflare Storage & AI Bindings (No Card Required)

In the **Cloudflare Dashboard**:

1. **Create D1 Database**
   - Go to **Workers & Pages → D1 SQL Database → Create**.
   - Name: `waxstage-db`.
   - Open the **Console** tab and paste the full contents of `migrations/0001_init.sql`, then click **Execute**.
   - Copy the **Database ID** and update `wrangler.jsonc` (`REPLACE_WITH_D1_DATABASE_ID_IN_DASHBOARD`) if desired, or bind it directly in the Pages Dashboard below.
2. **Create Workers KV Namespace**
   - Go to **Workers & Pages → KV → Create a namespace**.
   - Name: `WAXSTAGE_RL`.
   - Copy the **Namespace ID** if updating `wrangler.jsonc`.
3. **Workers AI** requires **no manual creation** (10,000 Neurons/day free, resets 00:00 UTC, hard stop with no surprise charges).

*(Do **NOT** enable Cloudflare R2 — R2 requires attaching a payment method and is intentionally excluded from this architecture.)*

---

## 3. Deploy as a Single Cloudflare Pages Functions Project

1. Go to **Workers & Pages → Create → Pages → Connect to Git**.
2. Select your public GitHub repository (`yourusername/waxstage-studio`).
3. Configure build settings:
   - **Production branch**: `main`
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Click **Save and Deploy**. Cloudflare automatically builds `dist/` AND deploys every route inside `functions/api/*` as part of this single Pages project.

---

## 4. Configure Bindings & Secrets in the Cloudflare Dashboard

Open your Pages project → **Settings**:

### Bindings (Production & Preview)
- **D1 database**: Variable name `DB` → select `waxstage-db`
- **Workers AI**: Variable name `AI`
- **KV namespace**: Variable name `RL` → select `WAXSTAGE_RL`

### Variables and Secrets (Production & Preview)
1. **`GITHUB_DISPATCH_TOKEN`** *(Encrypt / Secret)*
   - Create a **Fine-Grained Personal Access Token** in GitHub (**Settings → Developer settings → Personal access tokens → Fine-grained tokens**).
   - **Repository access**: *Only select repositories* → pick `waxstage-studio`.
   - **Repository permissions**: `Actions: Read and write` (no other write permissions needed!).
2. **`GITHUB_REPO`** *(Plaintext variable)*
   - Exact slug in `owner/repo` format (e.g., `yourusername/waxstage-studio`).
3. **`STUDIO_PASSCODE`** *(Encrypt / Secret — recommended for public repos)*
   - A strong passcode protecting `/api/render/start`, `/api/ai/copy`, and D1 writes so random visitors cannot consume your daily quotas.

Trigger a redeploy in **Deployments → Retry deployment** after saving bindings and secrets.

---

## 5. Free-Tier Operational Summary

| Feature | Engine | Cost | Persistence |
| :--- | :--- | :--- | :--- |
| Live 6s Stanton T.60 Preview & WebM Export | In-browser HTML5 Canvas + `MediaRecorder` | $0 | Local |
| Editable SVG Layers (`DOMPurify`-sanitized) | Client SVG engine + Workers AI copy helper | $0 (10k Neurons/day) | Local / D1 |
| Google Flow 50 Daily Free Credits | Guided PNG frame + prompt → Official Flow → MP4 re-import | $0 (50 cr/day) | D1 Ledger |
| TikTok/Reels Spec H.264 MP4 Cloud Render | Public GitHub Actions FFmpeg (`yuv420p`, `+faststart`) | $0 (public repo) | 24h ephemeral artifact |
