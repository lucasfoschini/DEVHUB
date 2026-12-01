import { Text, View } from 'react-native'
import { space } from '@devhub/design-tokens'
import { causeLabel, formatDate, useResource } from '../app-context'
import { useTheme } from '../theme'
import { Card, ErrorText, Screen } from '../ui'

interface Overview {
  monitors: { total: number; up: number; down: number; unknown: number; paused: number }
  openIncidents: {
    id: string
    cause: string
    openedAt: string
    monitor: { id: string; name: string; project: { name: string } | null }
  }[]
  unreadNotifications: number
}

function Metric(props: { label: string; value: number; color?: string }) {
  const { s } = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={`${props.label}: ${props.value}`}
      style={[s.card, { flexBasis: '47%', flexGrow: 1 }]}
    >
      <Text style={s.caption}>{props.label}</Text>
      <Text style={[s.title, props.color ? { color: props.color } : null]}>{props.value}</Text>
    </View>
  )
}

/** What is up, what is down, what changed: same facts as the web Command Center. */
export function OverviewScreen() {
  const { s, colors } = useTheme()
  const { data, error, refreshing, refresh } = useResource<Overview>('/overview')
  return (
    <Screen title="Visão geral" refreshing={refreshing} onRefresh={refresh}>
      <ErrorText error={error} />
      {data && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
            <Metric
              label="Fora do ar"
              value={data.monitors.down}
              color={data.monitors.down ? colors.error : undefined}
            />
            <Metric label="Operacionais" value={data.monitors.up} />
            <Metric label="Incidentes abertos" value={data.openIncidents.length} />
            <Metric label="Alertas não lidos" value={data.unreadNotifications} />
          </View>
          <Text accessibilityRole="header" style={s.headline}>
            Precisa de atenção
          </Text>
          {data.monitors.total === 0 ? (
            <Card>
              <Text style={s.secondary}>
                Nenhum monitor configurado: não há como saber o que está fora do ar.
              </Text>
            </Card>
          ) : data.openIncidents.length === 0 ? (
            <Card>
              <Text style={s.secondary}>Nenhum incidente aberto.</Text>
            </Card>
          ) : (
            data.openIncidents.map((i) => (
              <Card key={i.id}>
                <Text style={s.body}>{i.monitor.name}</Text>
                <Text style={s.secondary}>{causeLabel(i.cause)}</Text>
                <Text style={s.caption}>
                  Desde {formatDate(i.openedAt)}
                  {i.monitor.project ? ` · ${i.monitor.project.name}` : ''}
                </Text>
              </Card>
            ))
          )}
        </>
      )}
    </Screen>
  )
}
