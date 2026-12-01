import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { causeLabel, formatDate, useApp, useResource } from '../app-context'
import { useTheme } from '../theme'
import { Button, Card, ErrorText, Screen, Status } from '../ui'

type Severity = 'info' | 'success' | 'warning' | 'critical'

interface Notification {
  id: string
  kind: string
  severity: Severity
  title: string
  body: string
  readAt: string | null
  createdAt: string
}

const SEVERITY_LABEL: Record<Severity, string> = {
  info: 'Informação',
  success: 'Resolvido',
  warning: 'Atenção',
  critical: 'Crítico',
}

/** In-app notifications (the same list as the web bell). Read on open; no push yet. */
export function AlertsScreen() {
  const { s, colors } = useTheme()
  const { api } = useApp()
  const { data, error, refreshing, refresh, reload } = useResource<{
    items: Notification[]
    unread: number
  }>('/notifications')
  const [actionError, setActionError] = useState<string | null>(null)

  const color: Record<Severity, string> = {
    info: colors.info,
    success: colors.success,
    warning: colors.warning,
    critical: colors.error,
  }

  async function markRead(path: string) {
    setActionError(null)
    try {
      await api('POST', path)
      reload()
    } catch (e) {
      setActionError((e as Error).message)
    }
  }

  return (
    <Screen title="Alertas" refreshing={refreshing} onRefresh={refresh}>
      <ErrorText error={error ?? actionError} />
      {data && data.unread > 0 && (
        <Button
          kind="secondary"
          label={`Marcar ${data.unread} como lidos`}
          onPress={() => void markRead('/notifications/read-all')}
        />
      )}
      {data?.items.length === 0 && (
        <Card>
          <Text style={s.secondary}>Nenhum alerta.</Text>
        </Card>
      )}
      {data?.items.map((n) => (
        <Pressable
          key={n.id}
          accessibilityRole="button"
          accessibilityHint={n.readAt ? undefined : 'Marca como lido'}
          disabled={n.readAt !== null}
          onPress={() => void markRead(`/notifications/${n.id}/read`)}
        >
          <Card>
            <View style={s.row}>
              <Status color={color[n.severity]} label={SEVERITY_LABEL[n.severity]} />
              {!n.readAt && <Text style={[s.caption, { color: colors.accentText }]}>Novo</Text>}
            </View>
            <Text style={s.body}>{n.title}</Text>
            {n.body ? (
              <Text style={s.secondary}>
                {n.kind === 'monitor.down' ? causeLabel(n.body) : n.body}
              </Text>
            ) : null}
            <Text style={s.caption}>{formatDate(n.createdAt)}</Text>
          </Card>
        </Pressable>
      ))}
    </Screen>
  )
}
