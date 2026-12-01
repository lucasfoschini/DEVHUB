# 0011 — Mobile app (Expo) and native-client authentication

Date: 2026-12-01. Status: accepted.

## Context

Phase 8 (MASTER_PLAN §38) asks for a mobile app with adapted navigation, monitoring, alerts, activity and authorized operations. The API authenticates browsers with a Better Auth cookie and blocks state-changing requests whose Origin is not the web origin (`origin.ts`). A phone on the local network reaches the web origin under another host (for example `http://192.168.0.10:5173`), and Better Auth outside development rejects requests without an Origin (`MISSING_OR_NULL_ORIGIN`).

## Decision

- `apps/mobile`: Expo SDK 58 (React Native 0.88, React 19.3), TypeScript, no router. Four tabs in a hand-made tab bar: Visão geral, Monitores, Alertas, Conta. Colours, spacing and radii come from `@devhub/design-tokens`, which Metro compiles from the workspace. Runtime dependencies: `expo`, `expo-secure-store`, `expo-status-bar`, `react-native-safe-area-context`. All MIT, at the versions Expo 58 bundles.
- Authentication for native clients:
  - The app signs in with email and password and sends `Origin: devhub://` (its URL scheme). The scheme is in Better Auth `trustedOrigins`. A browser cannot send it.
  - Better Auth's built-in `bearer` plugin returns the session token in `set-auth-token`. The app keeps it in the OS keychain/keystore (`expo-secure-store`) and sends `Authorization: Bearer`. Requests use `credentials: 'omit'`, so no cookie jar adds a second credential.
  - `requireSameOrigin` lets bearer requests through. A cross-site page cannot attach `Authorization` without a CORS preflight, and the API grants no CORS. Cookie requests keep the Origin check.
  - It is an ordinary Better Auth session: Settings › Sessões lists it and can revoke it, and a 401 sends the app back to sign-in.
- What the app does: overview counts and open incidents; monitors with 24 h uptime, P95 and "Verificar agora" (member or above, the only write besides marking alerts read); in-app notifications with mark read; workspace switching and sign-out. Data refreshes on pull, every 30 s and on return to the foreground, only while the app is open.
- The API client (`src/client.ts`) has no React Native imports, so `node --test` covers it. ADR 0009 planned a shared client package once a second client existed. It is not extracted: the CLI builds with `tsc` for Node and stores a cookie, while the app runs through Metro and stores a bearer token. They share only `fetch`. Monitor error labels are duplicated from the web app (marked `shortcut:`).

## Consequences

- No push notifications. Expo push needs an EAS project and an Expo account, which only the user can create. Alerts appear when the app is opened.
- No store build, signing or icons beyond the desktop icon. The app runs in Expo Go (`pnpm --filter @devhub/mobile start`). On the local network the web dev server must listen on the LAN (`pnpm --filter @devhub/web dev --host`), which exposes it to that network.
- Over plain http outside the local network the password would travel unencrypted. The sign-in screen warns when the address is not local and not https.
- Projects, Git, deploys and module editing stay in the web app.
