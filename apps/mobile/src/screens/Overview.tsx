import { Pressable, Text, View } from 'react-native'
import { Activity, ChevronRight, GitCommitHorizontal, TriangleAlert } from 'lucide-react-native'
import { space } from '@devhub/design-tokens'
import { causeLabel, formatDate, useApp, useResource } from '../app-context'
import { useTheme } from '../theme'
import {
  Empty,
  ErrorText,
  Glass,
  LetterTile,
  Metrics,
  Pill,
  Row,
  Screen,
  Section,
  Status,
} from '../ui'
import { PROJECT_STATUS, type ProjectStatus } from '../projects'

interface Overview {
  projects: {
    byStatus: Partial<Record<ProjectStatus, number>>
    recent: { id: string; name: string; status: ProjectStatus; updatedAt: string }[]
  }
  monitors: { total: number; up: number; down: number; unknown: number; paused: number }
  openIncidents: {
    id: string
    cause: string
    openedAt: string
    monitor: { id: string; name: string; project: { name: string } | null }
  }[]
  recentPushes: { id: string; fullName: string; pushedAt: string }[]
  unreadNotifications: number
}

/** Live-activity pill (prototype `.activity`), shown only for a real open incident. */
function IncidentPill(props: { count: number; first: string; onPress: () => void }) {
  const { s, colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${props.count} incidente${props.count > 1 ? 's' : ''} aberto${props.count > 1 ? 's' : ''}: ${props.first}. Abrir Saúde`}
      onPress={props.onPress}
    >
      <Glass
        style={{
          borderRadius: 999,
          paddingVertical: 10,
          paddingHorizontal: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
        }}
      >
        <View
          style={{
            width: 31,
            height: 31,
            borderRadius: 16,
            backgroundColor: colors.error,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TriangleAlert size={16} color={colors.canvas} strokeWidth={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.rowTitle} numberOfLines={1}>
            {props.first}
          </Text>
          <Text style={s.tiny}>
            {props.count > 1 ? `+${props.count - 1} incidente(s) aberto(s)` : 'Incidente aberto'}
          </Text>
        </View>
        <ChevronRight size={16} color={colors.textSecondary} />
      </Glass>
    </Pressable>
  )
}

/** Same facts as the web Command Center, laid out like the prototype's phone Overview. */
export function OverviewScreen() {
  const { colors } = useTheme()
  const { go } = useApp()
  const { data, error, refreshing, refresh } = useResource<Overview>('/overview')
  const active = data
    ? Object.entries(data.projects.byStatus)
        .filter(([k]) => k !== 'archived')
        .reduce((n, [, v]) => n + (v ?? 0), 0)
    : 0

  return (
    <Screen
      title="Visão geral"
      subtitle="O que está funcionando, o que está falhando e o que mudou."
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <ErrorText error={error} />
      {data && (
        <>
          {data.openIncidents.length > 0 && (
            <IncidentPill
              count={data.openIncidents.length}
              first={`${data.openIncidents[0]!.monitor.name} fora do ar`}
              onPress={() => go('health')}
            />
          )}
          <Metrics
            items={[
              {
                label: 'Fora do ar',
                value: String(data.monitors.down),
                caption: `de ${data.monitors.total} monitores`,
                tone: data.monitors.down ? colors.error : undefined,
              },
              { label: 'Operacionais', value: String(data.monitors.up), caption: 'Monitores' },
              { label: 'Projetos ativos', value: String(active), caption: 'Sem arquivados' },
              {
                label: 'Alertas',
                value: String(data.unreadNotifications),
                caption: 'Não lidos',
              },
            ]}
          />

          <Section title="Precisa de atenção">
            {data.monitors.total === 0 ? (
              <Empty>Nenhum monitor configurado: não há como saber o que está fora do ar.</Empty>
            ) : data.openIncidents.length === 0 ? (
              <Empty>Nenhum incidente aberto.</Empty>
            ) : (
              <View>
                {data.openIncidents.map((i, n) => (
                  <Row
                    key={i.id}
                    icon={Activity}
                    iconColor={colors.error}
                    title={i.monitor.name}
                    subtitle={`${causeLabel(i.cause)} · desde ${formatDate(i.openedAt)}`}
                    trailing={<Status color={colors.error} label="Fora do ar" />}
                    last={n === data.openIncidents.length - 1}
                  />
                ))}
              </View>
            )}
          </Section>

          <Section
            title="Projetos recentes"
            action={<Pill label="Ver todos" onPress={() => go('projects')} />}
          >
            {data.projects.recent.length === 0 ? (
              <Empty>Nenhum projeto ativo.</Empty>
            ) : (
              <View>
                {data.projects.recent.map((p, n) => {
                  const st = PROJECT_STATUS[p.status]
                  return (
                    <Row
                      key={p.id}
                      leading={<LetterTile name={p.name} />}
                      title={p.name}
                      subtitle={`Atualizado ${formatDate(p.updatedAt)}`}
                      trailing={<Status color={st.color(colors)} label={st.label} />}
                      last={n === data.projects.recent.length - 1}
                    />
                  )
                })}
              </View>
            )}
          </Section>

          <Section title="Atividade Git">
            {data.recentPushes.length === 0 ? (
              <Empty>Nenhum push recente nos repositórios importados.</Empty>
            ) : (
              <View>
                {data.recentPushes.map((r, n) => (
                  <Row
                    key={r.id}
                    icon={GitCommitHorizontal}
                    title={r.fullName}
                    subtitle={`Push ${formatDate(r.pushedAt)}`}
                    last={n === data.recentPushes.length - 1}
                  />
                ))}
              </View>
            )}
          </Section>
        </>
      )}
    </Screen>
  )
}
