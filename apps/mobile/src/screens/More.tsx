import { useState } from 'react'
import { Text, View } from 'react-native'
import { Bell, Check, LogOut, Server } from 'lucide-react-native'
import { useApp, useResource, type Role } from '../app-context'
import { useTheme } from '../theme'
import { ErrorText, LetterTile, Pill, Row, Screen, Section } from '../ui'

interface WorkspaceRow {
  id: string
  name: string
  role: Role
  personal: boolean
  active: boolean
}

const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Membro',
  viewer: 'Leitor',
}

/** "Mais": account, workspace switch, alerts and sign-out. */
export function MoreScreen() {
  const { s, colors } = useTheme()
  const { me, session, api, reloadMe, signOut, push, unread } = useApp()
  const workspaces = useResource<WorkspaceRow[]>('/workspaces')
  const [error, setError] = useState<string | null>(null)

  async function activate(id: string) {
    setError(null)
    try {
      await api('POST', '/workspaces/active', { workspaceId: id })
      reloadMe()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Screen title="Mais" refreshing={workspaces.refreshing} onRefresh={workspaces.refresh}>
      <View>
        <Row
          leading={<LetterTile name={me.user.name} />}
          title={me.user.name}
          subtitle={me.user.email}
        />
        <Row icon={Server} title="Servidor" subtitle={session.url} />
        <Row
          icon={Bell}
          title="Alertas"
          subtitle={unread ? `${unread} não lido${unread === 1 ? '' : 's'}` : 'Nenhum não lido'}
          onPress={() => push('alerts')}
          last
        />
      </View>

      <Section title="Workspace">
        <ErrorText error={workspaces.error ?? error} />
        <View accessibilityRole="radiogroup">
          {workspaces.data?.map((w, n) => (
            <Row
              key={w.id}
              leading={<LetterTile name={w.personal ? 'Pessoal' : w.name} />}
              title={w.personal ? 'Pessoal' : w.name}
              subtitle={ROLE_LABEL[w.role]}
              trailing={w.active ? <Check size={18} color={colors.accentText} /> : undefined}
              onPress={w.active ? undefined : () => void activate(w.id)}
              accessibilityLabel={`${w.personal ? 'Pessoal' : w.name}, ${ROLE_LABEL[w.role]}${w.active ? ', ativo' : ''}`}
              last={n === workspaces.data!.length - 1}
            />
          ))}
        </View>
        <Text style={s.tiny}>Membros e convites ficam no app web, em Configurações › Equipe.</Text>
      </Section>

      <Pill icon={LogOut} label="Sair" onPress={signOut} block />
    </Screen>
  )
}
