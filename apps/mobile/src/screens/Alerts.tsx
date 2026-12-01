import { useState } from 'react'
import { View } from 'react-native'
import {
  CircleCheck,
  Info,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react-native'
import { causeLabel, formatDate, useApp, useResource } from '../app-context'
import { useTheme } from '../theme'
import { Empty, ErrorText, Pill, Row, Screen } from '../ui'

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

const ICON: Record<Severity, LucideIcon> = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  critical: OctagonAlert,
}

/** In-app notifications (the web bell's list). Opened from the bell; tap marks one read. */
export function AlertsScreen() {
  const { colors } = useTheme()
  const { api, refreshUnread } = useApp()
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
      refreshUnread()
    } catch (e) {
      setActionError((e as Error).message)
    }
  }

  return (
    <Screen
      title="Alertas"
      subtitle={data ? `${data.unread} não lido${data.unread === 1 ? '' : 's'}` : undefined}
      action={
        data && data.unread > 0 ? (
          <Pill
            label="Marcar lidos"
            accessibilityLabel={`Marcar ${data.unread} alertas como lidos`}
            onPress={() => void markRead('/notifications/read-all')}
          />
        ) : undefined
      }
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <ErrorText error={error ?? actionError} />
      {data?.items.length === 0 ? (
        <Empty>Nenhum alerta.</Empty>
      ) : (
        <View>
          {data?.items.map((n, i) => {
            const body = n.kind === 'monitor.down' ? causeLabel(n.body) : n.body
            return (
              <Row
                key={n.id}
                icon={ICON[n.severity]}
                iconColor={color[n.severity]}
                title={n.title}
                subtitle={[body, formatDate(n.createdAt)].filter(Boolean).join(' · ')}
                trailing={
                  n.readAt ? undefined : (
                    <View
                      accessibilityLabel="Não lido"
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: colors.accentText,
                      }}
                    />
                  )
                }
                onPress={n.readAt ? undefined : () => void markRead(`/notifications/${n.id}/read`)}
                accessibilityHint={n.readAt ? undefined : 'Marca como lido'}
                last={i === data.items.length - 1}
              />
            )
          })}
        </View>
      )}
    </Screen>
  )
}
