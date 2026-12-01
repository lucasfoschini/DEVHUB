import { useState } from 'react'
import { Text, View } from 'react-native'
import { causeLabel, formatDate, percent, useApp, useResource } from '../app-context'
import { useTheme } from '../theme'
import { Button, Card, ErrorText, Screen, Status } from '../ui'

interface Monitor {
  id: string
  name: string
  url: string
  enabled: boolean
  state: 'unknown' | 'up' | 'down'
  lastCheckedAt: string | null
  project: { name: string } | null
  last24h: { checks: number; uptime: number | null; p95: number | null }
}

interface CheckResult {
  ok: boolean
  statusCode: number | null
  latencyMs: number | null
  error: string | null
}

export function MonitorsScreen() {
  const { s, colors } = useTheme()
  const { api, me } = useApp()
  const { data, error, refreshing, refresh, reload } = useResource<Monitor[]>('/monitors')
  const [checking, setChecking] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const canCheck = me.workspace.role !== 'viewer'

  const state = (m: Monitor) =>
    !m.enabled
      ? { color: colors.offline, label: 'Pausado' }
      : m.state === 'up'
        ? { color: colors.success, label: 'Operacional' }
        : m.state === 'down'
          ? { color: colors.error, label: 'Fora do ar' }
          : { color: colors.neutral, label: 'Sem dados' }

  /** The one write action here: run a check now (member or above; the API limits the rate). */
  async function check(m: Monitor) {
    setChecking(m.id)
    setResult(null)
    try {
      const r = await api<CheckResult>('POST', `/monitors/${m.id}/check`)
      const detail = [
        r.statusCode !== null && `HTTP ${r.statusCode}`,
        r.latencyMs !== null && `${r.latencyMs} ms`,
        r.error && causeLabel(r.error),
      ].filter(Boolean)
      setResult(`${m.name}: ${r.ok ? 'respondeu' : 'falhou'} (${detail.join(', ')})`)
      reload()
    } catch (e) {
      setResult((e as Error).message)
    } finally {
      setChecking(null)
    }
  }

  return (
    <Screen title="Monitores" refreshing={refreshing} onRefresh={refresh}>
      <ErrorText error={error} />
      {result && (
        <Text accessibilityLiveRegion="polite" style={s.secondary}>
          {result}
        </Text>
      )}
      {data?.length === 0 && (
        <Card>
          <Text style={s.secondary}>Nenhum monitor. Crie um no app web, em Observabilidade.</Text>
        </Card>
      )}
      {data?.map((m) => {
        const st = state(m)
        return (
          <Card key={m.id}>
            <View style={s.row}>
              <Text style={[s.body, { flex: 1 }]} numberOfLines={1}>
                {m.name}
              </Text>
              <Status color={st.color} label={st.label} />
            </View>
            <Text style={s.caption} numberOfLines={1}>
              {m.url}
            </Text>
            <Text style={s.secondary}>
              24 h: {m.last24h.uptime === null ? 'dados insuficientes' : percent(m.last24h.uptime)}
              {m.last24h.p95 !== null ? ` · P95 ${m.last24h.p95} ms` : ''}
            </Text>
            <Text style={s.caption}>Última verificação: {formatDate(m.lastCheckedAt)}</Text>
            {canCheck && m.enabled && (
              <Button
                kind="secondary"
                label={checking === m.id ? 'Verificando…' : 'Verificar agora'}
                accessibilityLabel={`Verificar ${m.name} agora`}
                disabled={checking !== null}
                onPress={() => void check(m)}
              />
            )}
          </Card>
        )
      })}
    </Screen>
  )
}
