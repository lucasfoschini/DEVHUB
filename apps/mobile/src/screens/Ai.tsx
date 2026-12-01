import { useState } from 'react'
import { Text, View } from 'react-native'
import { Sparkles } from 'lucide-react-native'
import { formatDate, useResource } from '../app-context'
import { useTheme } from '../theme'
import { Empty, ErrorText, Row, Screen } from '../ui'

interface Prompt {
  id: string
  title: string
  body: string
  tags: string[]
  updatedAt: string
  project: { name: string } | null
}

/** AI Center on the phone: the workspace's prompt library, read-only. No model runs here. */
export function AiScreen() {
  const { s, colors } = useTheme()
  const { data, error, refreshing, refresh } = useResource<Prompt[]>('/prompts')
  const [open, setOpen] = useState<string | null>(null)

  return (
    <Screen
      title="AI Center"
      subtitle="Biblioteca de prompts do workspace. Toque para ver o texto."
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <ErrorText error={error} />
      {data?.length === 0 ? (
        <Empty>Nenhum prompt. Crie no AI Center do app web.</Empty>
      ) : (
        <View>
          {data?.map((p, n) => (
            <View key={p.id}>
              <Row
                icon={Sparkles}
                iconColor={colors.accentText}
                title={p.title}
                subtitle={[p.project?.name, p.tags.join(', '), formatDate(p.updatedAt)]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => setOpen(open === p.id ? null : p.id)}
                accessibilityLabel={`${p.title}, ${open === p.id ? 'recolher' : 'mostrar texto'}`}
                last={n === data.length - 1 && open !== p.id}
              />
              {open === p.id && (
                <View style={[s.panel, { paddingVertical: 12, marginBottom: 12 }]}>
                  <Text selectable style={[s.muted, { fontFamily: 'monospace' }]}>
                    {p.body}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </View>
      )}
    </Screen>
  )
}
