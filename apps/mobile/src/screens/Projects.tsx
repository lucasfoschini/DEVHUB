import { useState } from 'react'
import { TextInput, View } from 'react-native'
import { useResource } from '../app-context'
import { useTheme } from '../theme'
import { PROJECT_STATUS, type ProjectStatus } from '../projects'
import { Empty, ErrorText, LetterTile, Row, Screen, Status } from '../ui'

interface Project {
  id: string
  name: string
  description: string
  status: ProjectStatus
}

export function ProjectsScreen() {
  const { s, colors } = useTheme()
  const { data, error, refreshing, refresh } = useResource<{ items: Project[] }>(
    '/projects?limit=100',
  )
  const [query, setQuery] = useState('')
  const q = query.trim().toLocaleLowerCase('pt-BR')
  const list = (data?.items ?? []).filter(
    (p) =>
      !q ||
      p.name.toLocaleLowerCase('pt-BR').includes(q) ||
      p.description.toLocaleLowerCase('pt-BR').includes(q),
  )

  return (
    <Screen
      title="Projetos"
      subtitle="Projetos do workspace, com status e descrição."
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <TextInput
        accessibilityLabel="Buscar projetos"
        placeholder="Buscar projetos…"
        placeholderTextColor={colors.textTertiary}
        style={s.input}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        clearButtonMode="while-editing"
      />
      <ErrorText error={error} />
      {data && list.length === 0 ? (
        <Empty>
          {q ? 'Nenhum projeto com esse termo.' : 'Nenhum projeto. Crie um no app web.'}
        </Empty>
      ) : (
        <View>
          {list.map((p, n) => {
            const st = PROJECT_STATUS[p.status]
            return (
              <Row
                key={p.id}
                leading={<LetterTile name={p.name} />}
                title={p.name}
                subtitle={p.description || 'Sem descrição'}
                trailing={<Status color={st.color(colors)} label={st.label} />}
                last={n === list.length - 1}
              />
            )
          })}
        </View>
      )}
    </Screen>
  )
}
