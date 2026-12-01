import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useApp, useResource, type Role } from '../app-context'
import { useTheme } from '../theme'
import { Button, Card, ErrorText, Screen } from '../ui'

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

export function AccountScreen() {
  const { s, colors } = useTheme()
  const { me, session, api, reloadMe, signOut } = useApp()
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
    <Screen title="Conta" refreshing={workspaces.refreshing} onRefresh={workspaces.refresh}>
      <Card>
        <Text style={s.body}>{me.user.name}</Text>
        <Text style={s.secondary}>{me.user.email}</Text>
        <Text style={s.caption}>{session.url}</Text>
      </Card>
      <Text accessibilityRole="header" style={s.headline}>
        Workspace
      </Text>
      <ErrorText error={workspaces.error ?? error} />
      {workspaces.data?.map((w) => (
        <Pressable
          key={w.id}
          accessibilityRole="radio"
          accessibilityState={{ checked: w.active }}
          accessibilityLabel={`${w.personal ? 'Pessoal' : w.name}, ${ROLE_LABEL[w.role]}`}
          onPress={() => !w.active && void activate(w.id)}
        >
          <Card>
            <View style={s.row}>
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  borderWidth: 2,
                  borderColor: w.active ? colors.actionPrimary : colors.borderControl,
                  backgroundColor: w.active ? colors.actionPrimary : 'transparent',
                }}
              />
              <Text style={[s.body, { flex: 1 }]}>{w.personal ? 'Pessoal' : w.name}</Text>
              <Text style={s.caption}>{ROLE_LABEL[w.role]}</Text>
            </View>
          </Card>
        </Pressable>
      ))}
      <Text style={s.caption}>Membros e convites ficam no app web, em Configurações › Equipe.</Text>
      <Button kind="secondary" label="Sair" onPress={signOut} />
    </Screen>
  )
}
