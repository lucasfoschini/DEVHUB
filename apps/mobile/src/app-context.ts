import { createContext, use, useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import type { Session } from './client'

export type Role = 'owner' | 'admin' | 'member' | 'viewer'

export interface Me {
  user: { id: string; name: string; email: string }
  workspace: { id: string; name: string; role: Role; personal: boolean }
}

export type TabId = 'overview' | 'projects' | 'health' | 'ai' | 'more'
export type Pushed = 'alerts'

export interface AppValue {
  session: Session
  me: Me
  api: <T>(method: string, path: string, body?: unknown) => Promise<T>
  reloadMe: () => void
  signOut: () => void
  /** Switches tab (and closes a pushed screen). */
  go: (tab: TabId) => void
  /** Opens a screen on top of the tabs, with a back button. */
  push: (screen: Pushed) => void
  unread: number
  refreshUnread: () => void
}

export const AppContext = createContext<AppValue | null>(null)

export function useApp() {
  const value = use(AppContext)
  if (!value) throw new Error('useApp outside <AppContext>')
  return value
}

const REFRESH_MS = 30_000

/** GET a resource; refreshes every 30 s and on return to the foreground, only while the app is
 *  active (no background polling). */
export function useResource<T>(path: string) {
  const { api } = useApp()
  const [state, setState] = useState<{ data: T | null; error: string | null }>({
    data: null,
    error: null,
  })
  const [tick, setTick] = useState(0)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    let live = true
    void api<T>('GET', path)
      .then(
        (data) => live && setState({ data, error: null }),
        (e: Error) => live && setState((s) => ({ data: s.data, error: e.message })),
      )
      .finally(() => live && setRefreshing(false))
    return () => {
      live = false
    }
  }, [api, path, tick])

  useEffect(() => {
    const bump = () => setTick((n) => n + 1)
    const timer = setInterval(() => AppState.currentState === 'active' && bump(), REFRESH_MS)
    const sub = AppState.addEventListener('change', (s) => s === 'active' && bump())
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [])

  const refresh = useCallback(() => {
    setRefreshing(true)
    setTick((n) => n + 1)
  }, [])
  const reload = useCallback(() => setTick((n) => n + 1), [])
  return { ...state, refreshing, refresh, reload }
}

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
export const formatDate = (iso: string | null) => (iso ? dateTime.format(new Date(iso)) : '—')

// shortcut: copied from apps/web/src/monitors/monitors.ts (ERROR_LABEL); move both to a shared
// package if a third client needs it.
const CAUSE_LABEL: Record<string, string> = {
  timeout: 'Tempo esgotado',
  dns: 'DNS não resolveu',
  connection_refused: 'Conexão recusada',
  connection_reset: 'Conexão interrompida',
  tls: 'Erro de TLS/certificado',
  http_status: 'Status HTTP de erro',
  blocked_address: 'Endereço bloqueado (rede privada)',
  invalid_url: 'URL inválida',
  unsupported_protocol: 'Protocolo não suportado',
  credentials_in_url: 'URL com credenciais',
  network: 'Erro de rede',
}
/** Monitor failure causes are machine-readable codes; this is their label. */
export const causeLabel = (cause: string) => CAUSE_LABEL[cause] ?? cause

export const percent = (v: number) => `${(v * 100).toFixed(v === 1 ? 0 : 2).replace('.', ',')}%`
