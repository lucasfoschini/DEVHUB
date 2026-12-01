import type { Session } from './client'

// Browser preview only (`pnpm --filter @devhub/mobile web`): there is no keychain on the web, so
// the session lives in sessionStorage and ends with the tab. Phones use storage.ts.
const KEY = 'devhub.session'
const URL_KEY = 'devhub.url'

// Typed locally: the app's tsconfig has no DOM lib, and only this web-only file needs it.
const web = globalThis as unknown as {
  sessionStorage: {
    getItem(key: string): string | null
    setItem(key: string, value: string): void
    removeItem(key: string): void
  }
  location: { origin: string }
}
const sessionStorage = web.sessionStorage

export async function loadSession(): Promise<Session | null> {
  const raw = sessionStorage.getItem(KEY)
  return raw ? (JSON.parse(raw) as Session) : null
}

export async function saveSession(session: Session) {
  sessionStorage.setItem(KEY, JSON.stringify(session))
  sessionStorage.setItem(URL_KEY, session.url)
}

export const clearSession = async () => sessionStorage.removeItem(KEY)

/** The preview's own origin: metro.config.cjs proxies /api from it to the local API. */
export const lastUrl = async () => sessionStorage.getItem(URL_KEY) ?? web.location.origin
