# Production deployment (locked, server-based)

This turns the local dev setup into a single locked production service:

- One origin serves the web app **and** the API (the backend serves the
  built app itself), so there is no CORS surface and no separate frontend host.
- Every `/api/*` request requires a valid Supabase access token, verified
  against the project's public JWKS. Without `OPENCODE_SUPABASE_URL` the
  server falls back to minted-password mode — the production configs below
  require the variable, so a misconfigured deploy fails loud instead of open.
- State (SQLite database under `$HOME/.local/share/opencode`, config, logs)
  persists on a volume/disk at `/var/data`.

What this does **not** change: the server only sees files that exist on the
machine it runs on. Projects from your laptop are not magically there —
clone or copy them onto the server, or keep using the local backend.

## Option A: any VPS with Docker + a domain

1. Point your domain (for example `opencode.example.com`) at the server with a DNS `A` record.
2. Copy `deploy/.env.production.example` to `deploy/.env.production` and fill in `DOMAIN` and your Supabase values (`OPENCODE_SUPABASE_URL` plus the same URL and publishable key as `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
3. In Supabase Dashboard → Authentication → URL Configuration, set the Site URL to `https://<DOMAIN>` and add redirect URL `https://<DOMAIN>/**` so Google/GitHub sign-in returns to the app.
4. Deploy:

   ```bash
   docker compose --env-file deploy/.env.production -f deploy/docker-compose.yml up -d --build
   ```

5. Open `https://<DOMAIN>`, sign in. Unauthenticated API calls answer `401`.

The backend container publishes no port; only Caddy (80/443) is public, and it terminates HTTPS automatically.

## Option B: Render (Blueprint)

The Blueprint at `render.yaml` in the repo root defines one Docker web service. As committed it uses the **free plan with no disk**: sessions and history live on the ephemeral filesystem and reset on redeploy/restart (fine for a demo). To persist data, switch the service to a paid plan and attach a disk mounted at `/var/data`, then set `HOME=/var/data` in the service env. It will:

- build `deploy/Dockerfile.backend` (this also builds the web app into the image),
- serve traffic on your service's `*.onrender.com` HTTPS URL with no custom domain needed,
- prompt for `OPENCODE_SUPABASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` when you apply the Blueprint — set them to your Supabase project URL and publishable key. The `VITE_` values are baked in at build time, so changing them means a redeploy.

After the first deploy, add `https://<service>.onrender.com/**` to Supabase's redirect allowlist, then open the service URL and sign in.

Notes: if you upgrade to a disk-backed paid plan, the service runs a single instance and briefly goes offline during deploys; disk snapshots exist but are not a substitute for backing up the database file (`opencode.db` under `$HOME/.local/share/opencode/`).

## Option C: no domain — Tailscale Serve

If you have no domain, run the backend anywhere (including your own machine) and expose it only to your tailnet:

```bash
OPENCODE_SUPABASE_URL=https://<project-ref>.supabase.co bun dev serve --port 4096
tailscale serve --bg http://localhost:4096
```

Tailscale gives you an `https://<machine>.<tailnet>.ts.net` address with a valid certificate, reachable only by your tailnet devices, and the API is still gated by Supabase tokens. Add that origin to Supabase's redirect allowlist before using OAuth buttons.

## Browser automation (local installs)

[browse](https://github.com/anomalyco/browse) lets the agent drive your real Chrome/Chromium (or Firefox): open tabs in the background, read pages, click, type, screenshot, and hand tabs back to you for logins/2FA. It is an MCP server plus a browser extension, installed once per machine:

```bash
curl -fsSL https://opencode.ai/browse/install | bash
```

That installs the `browse` binary, adds the MCP entry to your OpenCode config (`mcp.servers.browse`), and opens the Chrome Web Store page. Add the extension there, then re-run `browse install` (or `browse pair`) to pair it — the new `browse` tools (`navigate`, `snapshot`, `click`, `screenshot`, …) appear in OpenCode after its MCP servers reload. Verify any time with `browse status`.

The production image also ships browse for **server-side autonomous browsing**: it drives a dedicated headless Firefox profile (`browse firefox --headless`, WebDriver BiDi — no extension, no pairing, nothing for end users to install). The MCP entry is baked into `deploy/opencode.json`, the relay stays on the container's loopback, and Firefox starts lazily on first use. Two caveats: a headless Firefox tab needs a few hundred MB of RAM (the free Render plan may OOM the browser tab under load — a paid plan is the comfortable home for this), and the dedicated profile's cookies/logins live on the service filesystem, so they reset with the disk tier (ephemeral on free, persistent with the paid disk).

For a browser on your own machine instead, browse is a **local** integration: the relay must stay on loopback (or a private network such as Tailscale/WireGuard via `browse install --remote`). Do not expose the relay on the public internet.

## App connectors (MCP)

The baked server config (`deploy/opencode.json`) registers one generic remote MCP server named **`apps`** backed by a hosted app-connector session (all toolkits in one endpoint; the API key arrives via the `COMPOSIO_API_KEY` environment variable and is never committed). In the app it appears simply as **apps** under Settings → Extensions → MCP, with no provider branding. From any chat the agent can search the available app tools, start an OAuth connection for an app (the user approves in their browser), and then use that app's tools in-session. The session is deployment-wide, so connected accounts are shared by everyone who can use this backend — do not point it at personal accounts you would not share with the deployment's users. Rotate the key in the provider dashboard if it is ever exposed; redeploy after changing it.

## Security checklist

- `OPENCODE_SUPABASE_URL` is set (server logs `server listening on …` and no `server password` line).
- The backend port is never published directly; only the TLS proxy is public (Options A/C) or the platform TLS endpoint is (Option B).
- Publishable/anon keys are public by design. Never put a secret (`sb_secret_…`) or service-role key in `VITE_` variables or in this repo.
- Any valid Supabase user can sign in. To restrict further, that is a deliberate follow-up (server-side email allowlist in token verification), not a UI toggle.
- Back up the data volume/disk; it holds sessions and history.
