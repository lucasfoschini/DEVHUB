# DevHub

One workspace for a developer's projects, repositories, deploys, servers, monitors and AI tooling, on the web, on Windows and on the phone.

## What it does

- **Overview:** what is up, what is down and what changed.
- **Projects and Git:** projects linked to GitHub repositories. GitHub OAuth, public or private repositories.
- **Observability:** HTTP monitors with uptime, P95 latency and incidents. Alerts in the app, or by webhook to Slack, Discord or any URL.
- **Deployments and Infrastructure:** read-only views of GitHub Actions, Render, Vercel and Neon, with your own API keys.
- **Secrets Vault:** encrypted values (AES-256-GCM), audited reveal, rotation.
- **Knowledge Base and AI Center:** Markdown notes, a prompt library, and local Markdown folders (Obsidian vaults included) through the desktop app.
- **Automations:** event, schedule or manual trigger → condition → webhook or in-app notification.
- **Teams:** shared workspaces, link invitations, and owner / admin / member / viewer roles.
- **Windows app:** tray, global shortcut (Ctrl+Shift+Space), local Git status, Docker containers, and a Local Agent that answers read-only requests from any browser.
- **Mobile app (Expo):** overview, monitors with "check now", alerts, projects and prompts.
- **CLI:** `devhub status`, projects, repos, monitors, deploys.

## Stack

| Part     | Technology                                      |
| -------- | ----------------------------------------------- |
| Web      | React 19, Vite, React Router, Tailwind 4, Radix |
| API      | NestJS, Prisma 7, PostgreSQL 18, Better Auth    |
| Desktop  | Tauri 2 (Rust), loads the web app in WebView2   |
| Mobile   | Expo SDK 58, React Native 0.88                  |
| Monorepo | pnpm 9.15.9 workspaces, Turborepo, TypeScript 6 |

```text
apps/api        API (prisma/ holds the schema and migrations)
apps/web        web app
apps/desktop    Windows app (src-tauri/)
apps/mobile     mobile app
apps/cli        devhub CLI
packages/       design tokens and shared tsconfig
docs/deploy/    deploy guide
```

## Run locally

Requires Node ≥ 22.18, pnpm 9.15.9 and Docker.

```bash
pnpm install
docker compose up -d                       # PostgreSQL on 127.0.0.1:5433
cp apps/api/.env.example apps/api/.env     # set BETTER_AUTH_SECRET (and ENCRYPTION_KEY)
pnpm --filter @devhub/api db:migrate
pnpm dev                                   # web http://localhost:5173 + API :3000
```

With `pnpm dev` running:

```bash
pnpm desktop:dev                           # Windows app (needs Rust)
pnpm --filter @devhub/mobile web           # mobile app in the browser, localhost:8082
pnpm --filter @devhub/mobile start         # mobile app on a phone with Expo Go
```

## Checks

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter @devhub/api test:int         # API against the database
pnpm --filter @devhub/web test:e2e         # accessibility audit (installed Chrome)
```

CI runs the same checks on every push.

## Deploy

Vercel (web) + Render (API) + Neon (PostgreSQL). Step by step: [`docs/deploy/DEPLOY.md`](docs/deploy/DEPLOY.md).

Windows installer:

```powershell
$env:DEVHUB_URL = "https://<your-web-address>"
pnpm --filter @devhub/desktop desktop:build
```

The installer is about 2.6 MB. It is not code-signed yet, so SmartScreen warns on first run.
