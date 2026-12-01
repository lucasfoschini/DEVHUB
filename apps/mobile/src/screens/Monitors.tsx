import { useState } from 'react'
import { Text, View } from 'react-native'
import { Activity, RefreshCw } from 'lucide-react-native'
import { causeLabel, formatDate, percent, useApp, useResource } from '../app-context'
import { useTheme } from '../theme'
import { Empty, ErrorText, Metrics, Pill, Row, Screen, Section } from '../ui'

interface Monitor {
  id: string
  name: string
  url: string
  enabled: boolean
  state: 'unknown' | 'up' | 'down'
  lastCheckedAt: string | null
  last24h: { checks: number; uptime: number | null; p95: number | null }
}

interface CheckResult {
  ok: boolean
  statusCode: number | null
  latencyMs: number | null
  error: string | null
}

/** "Saúde": HTTP monitors. Figures are observed values from the last 24 h, never estimates. */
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

  /** The one write action here (member or above; the API allows one check per 10 s). */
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

  const enabled = data?.filter((m) => m.enabled) ?? []
  const count = (st: Monitor['state']) => enabled.filter((m) => m.state === st).length

  return (
    <Screen
      title="Saúde"
      subtitle="Monitores HTTP. Valores observados nas últimas 24 horas."
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <ErrorText error={error} />
      {data && data.length > 0 && (
        <Metrics
          items={[
            {
              label: 'Fora do ar',
              value: String(count('down')),
              tone: count('down') ? colors.error : undefined,
            },
            { label: 'Operacionais', value: String(count('up')) },
            { label: 'Sem dados', value: String(count('unknown')) },
            { label: 'Pausados', value: String(data.length - enabled.length) },
          ]}
        />
      )}
      {result && (
        <Text accessibilityLiveRegion="polite" style={s.muted}>
          {result}
        </Text>
      )}
      <Section title="Monitores">
        {data?.length === 0 ? (
          <Empty>Nenhum monitor. Crie um no app web, em Observabilidade.</Empty>
        ) : (
          <View>
            {data?.map((m, n) => {
              const st = state(m)
              const uptime =
                m.last24h.uptime === null ? 'dados insuficientes' : percent(m.last24h.uptime)
              return (
                <Row
                  key={m.id}
                  icon={Activity}
                  iconColor={st.color}
                  title={m.name}
                  subtitle={
                    `${st.label} · 24 h ${uptime}` +
                    (m.last24h.p95 !== null ? ` · P95 ${m.last24h.p95} ms` : '') +
                    `\nVerificado ${formatDate(m.lastCheckedAt)}`
                  }
                  trailing={
                    canCheck && m.enabled ? (
                      <Pill
                        icon={RefreshCw}
                        label={checking === m.id ? '…' : 'Verificar'}
                        accessibilityLabel={`Verificar ${m.name} agora`}
                        disabled={checking !== null}
                        onPress={() => void check(m)}
                      />
                    ) : undefined
                  }
                  last={n === data.length - 1}
                />
              )
            })}
          </View>
        )}
      </Section>
    </Screen>
  )
}
