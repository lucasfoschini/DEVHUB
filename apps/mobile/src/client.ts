/** DevHub API client for the app (ADR 0011). Pure: no React Native imports, so it runs in
 *  node --test. The API is reached through the web origin, like the CLI. */

/** Sent as Origin. Better Auth trusts it; a browser cannot send it. */
export const NATIVE_ORIGIN = 'devhub://'
const TIMEOUT_MS = 15_000

export interface Session {
  url: string
  token: string
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const LOCAL_HOST = /^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?$/

/** The origin of what the user typed, or null. Without a scheme, local hosts get http and
 *  everything else https. */
export function normalizeUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  const host = raw.split('/')[0]!
  const withScheme = /^https?:\/\//i.test(raw)
    ? raw
    : `${LOCAL_HOST.test(host) ? 'http' : 'https'}://${raw}`
  try {
    const url = new URL(withScheme)
    return url.hostname ? url.origin : null
  } catch {
    return null
  }
}

/** True when credentials would cross the internet unencrypted. */
export function isInsecureRemote(origin: string) {
  const url = new URL(origin)
  return url.protocol === 'http:' && !LOCAL_HOST.test(url.host) && !url.hostname.endsWith('.local')
}

async function call(
  url: string,
  token: string | null,
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${url}/api${path}`, {
      method,
      // The token is the credential; native cookie jars must not add a second one.
      credentials: 'omit',
      signal: abort.signal,
      headers: {
        Accept: 'application/json',
        Origin: NATIVE_ORIGIN,
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, `Sem conexão com ${url}`)
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    const text = await res.text()
    let message = `HTTP ${res.status}`
    try {
      message = (JSON.parse(text) as { message?: string }).message ?? message
    } catch {
      // not JSON
    }
    throw new ApiError(res.status, message)
  }
  return res
}

export async function request<T>(session: Session, method: string, path: string, body?: unknown) {
  const res = await call(session.url, session.token, method, path, body)
  return (res.status === 204 ? null : await res.json()) as T
}

/** Email and password sign-in. Returns the session token Better Auth's bearer plugin issues. */
export async function signIn(url: string, email: string, password: string): Promise<Session> {
  const res = await call(url, null, 'POST', '/auth/sign-in/email', { email, password })
  const token = res.headers.get('set-auth-token')
  if (!token) throw new ApiError(0, 'O servidor não devolveu um token (atualize o DevHub).')
  return { url, token }
}
