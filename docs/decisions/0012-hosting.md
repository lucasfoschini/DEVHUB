# 0012 — Hosting: Vercel (web), Render (API), Neon (database)

Date: 2026-12-01. Status: accepted.

## Context

DevHub ran only locally. The user already deploys on Vercel (front end), Render (back end) and Neon (PostgreSQL), and wants the web app and the Windows app online. Mobile comes later. The API listened on loopback only "until hosting and its proxy topology are decided" (THREAT_MODEL.md). Sign-in uses first-party cookies through the web origin (ADR 0003), which in development is Vite's `/api` proxy.

## Decision

- **Web on Vercel** (`apps/web/vercel.json`, project root `apps/web`):
  - Static Vite build.
  - `/api/*` is rewritten to the Render service, so the browser only ever talks to the web origin. Cookies stay first-party, and the Origin check (`origin.ts`) and Better Auth `trustedOrigins` keep comparing against `WEB_ORIGIN`.
  - Everything else falls back to `index.html` (client routing).
  - Hashed assets are cached for a year. `nosniff`, `Referrer-Policy` and `X-Frame-Options: DENY` are sent.
- **API on Render** (`render.yaml` Blueprint, service `devhub-api`, Starter plan, Virginia):
  - The build installs only `@devhub/api` and its workspace dependencies with the pinned pnpm, then runs `prisma generate` and `tsc`.
  - `prisma migrate deploy` runs as the pre-deploy command, so a failed migration stops the release.
  - Health check: `/api/health`.
  - `HOST` (new, default `127.0.0.1`) is set to `0.0.0.0` only there. Render's proxy is the only way in.
  - The instance must not sleep: the monitor scheduler and the automation worker run in this process. One instance; jobs are claimed with `FOR UPDATE SKIP LOCKED`, so more would also be safe.
- **Database on Neon**:
  - `DATABASE_URL` is the pooled URL, used at runtime through `@prisma/adapter-pg`.
  - `DIRECT_URL` (new, optional) is the direct URL. `prisma.config.ts` prefers it, so migrations bypass the pooler.
- **Windows app**: built with `DEVHUB_URL=<WEB_ORIGIN> pnpm --filter @devhub/desktop desktop:build`. The NSIS installer is about 2.6 MB and the installed executable about 11 MB, because the app loads the hosted web origin in WebView2 (ADR 0006).
- `pnpm start` in `apps/api` reads `.env` only when it exists (`--env-file-if-exists`), so the same command works locally and on a host that injects variables.

## Consequences

- The Render URL is written into `vercel.json`. Vercel rewrites cannot read environment variables. Renaming the service, or using a custom domain for the API, means editing that line.
- The API is also reachable at its `onrender.com` address. That adds no access: auth cookies belong to the web domain, so they are not sent there. Bearer tokens (mobile, ADR 0011) work on either address.
- Render has no South America region. Pick the Neon region closest to Virginia (AWS us-east-1) or accept the extra round trip per query.
- Session IP addresses in Settings show the proxy's address, not the user's. Trusting `X-Forwarded-For` needs a fixed proxy chain and is left for later.
- Not covered: code signing and auto-update for the Windows installer, custom domains, backups beyond Neon's own, and observability of the API itself (Render logs only).
