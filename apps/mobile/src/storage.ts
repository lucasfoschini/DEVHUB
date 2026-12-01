import * as SecureStore from 'expo-secure-store'
import type { Session } from './client'

const KEY = 'devhub.session'
const URL_KEY = 'devhub.url'

/** The session token lives in the OS keychain / keystore, never in plain storage. */
export async function loadSession(): Promise<Session | null> {
  const raw = await SecureStore.getItemAsync(KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as Session
  } catch {
    return null
  }
}

export async function saveSession(session: Session) {
  await SecureStore.setItemAsync(KEY, JSON.stringify(session))
  await SecureStore.setItemAsync(URL_KEY, session.url)
}

export const clearSession = () => SecureStore.deleteItemAsync(KEY)

/** Last server address, kept after sign-out to prefill the form. */
export const lastUrl = () => SecureStore.getItemAsync(URL_KEY)
