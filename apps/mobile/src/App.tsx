import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { space } from '@devhub/design-tokens'
import { AppContext, type AppValue, type Me } from './app-context'
import { ApiError, request, type Session } from './client'
import { AccountScreen } from './screens/Account'
import { AlertsScreen } from './screens/Alerts'
import { MonitorsScreen } from './screens/Monitors'
import { OverviewScreen } from './screens/Overview'
import { SignIn } from './screens/SignIn'
import { clearSession, loadSession, saveSession } from './storage'
import { ThemeContext, useSystemTheme, useTheme } from './theme'
import { Button, ErrorText } from './ui'

const TABS = [
  { id: 'overview', label: 'Visão geral', Screen: OverviewScreen },
  { id: 'monitors', label: 'Monitores', Screen: MonitorsScreen },
  { id: 'alerts', label: 'Alertas', Screen: AlertsScreen },
  { id: 'account', label: 'Conta', Screen: AccountScreen },
] as const
type TabId = (typeof TABS)[number]['id']

type State =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'offline'; session: Session; message: string }
  | { status: 'ready'; session: Session; me: Me }

export function App() {
  const theme = useSystemTheme()
  return (
    <ThemeContext value={theme}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <Root />
      </SafeAreaProvider>
    </ThemeContext>
  )
}

function Root() {
  const { s } = useTheme()
  const insets = useSafeAreaInsets()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  const signOut = useCallback(async (session?: Session) => {
    // Best effort: the server ends the session; the token is forgotten either way.
    if (session) void request(session, 'POST', '/auth/sign-out', {}).catch(() => undefined)
    await clearSession()
    setState({ status: 'signed-out' })
  }, [])

  useEffect(() => {
    let live = true
    void loadSession().then(async (session) => {
      if (!session) return live && setState({ status: 'signed-out' })
      try {
        const me = await request<Me>(session, 'GET', '/me')
        if (live) setState({ status: 'ready', session, me })
      } catch (e) {
        if (!live) return
        // Revoked or expired (e.g. from Settings › Sessões on the web): back to sign-in.
        if (e instanceof ApiError && e.status === 401) await signOut()
        else setState({ status: 'offline', session, message: (e as Error).message })
      }
    })
    return () => {
      live = false
    }
  }, [attempt, signOut])

  const reload = () => setAttempt((n) => n + 1)

  if (state.status === 'loading') {
    return (
      <View style={[s.screen, { justifyContent: 'center' }]}>
        <ActivityIndicator accessibilityLabel="Carregando" />
      </View>
    )
  }
  if (state.status === 'signed-out') {
    return (
      <View style={[s.screen, { paddingTop: insets.top }]}>
        <SignIn
          onSignedIn={(session) => {
            void saveSession(session).then(reload)
          }}
        />
      </View>
    )
  }
  if (state.status === 'offline') {
    return (
      <View style={[s.screen, s.content, { paddingTop: insets.top + space[6] }]}>
        <Text style={s.title}>Sem conexão</Text>
        <ErrorText error={state.message} />
        <Text style={s.secondary}>
          O celular precisa alcançar {state.session.url}. Na rede local, o computador deve estar
          rodando o DevHub com o servidor web aberto para a rede.
        </Text>
        <Button label="Tentar de novo" onPress={reload} />
        <Button kind="secondary" label="Sair" onPress={() => void signOut(state.session)} />
      </View>
    )
  }
  return <Signed session={state.session} me={state.me} reloadMe={reload} signOut={signOut} />
}

function Signed(props: {
  session: Session
  me: Me
  reloadMe: () => void
  signOut: (session?: Session) => Promise<void>
}) {
  const { s, colors } = useTheme()
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState<TabId>('overview')
  const { session, me, reloadMe, signOut } = props

  const value = useMemo<AppValue>(
    () => ({
      session,
      me,
      reloadMe,
      signOut: () => void signOut(session),
      api: async <T,>(method: string, path: string, body?: unknown) => {
        try {
          return await request<T>(session, method, path, body)
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) void signOut()
          throw e
        }
      },
    }),
    [session, me, reloadMe, signOut],
  )
  const Current = TABS.find((t) => t.id === tab)!.Screen

  return (
    <AppContext value={value}>
      <View style={[s.screen, { paddingTop: insets.top }]}>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
          <Text style={s.caption} numberOfLines={1}>
            {me.workspace.personal ? 'Workspace pessoal' : me.workspace.name}
            {me.workspace.role === 'viewer' ? ' · somente leitura' : ''}
          </Text>
        </View>
        {/* Keyed by workspace: switching remounts the screens, so no data crosses over. */}
        <View style={{ flex: 1 }} key={me.workspace.id}>
          <Current />
        </View>
        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: 'row',
            borderTopWidth: 1,
            borderTopColor: colors.borderSubtle,
            backgroundColor: colors.surface,
            paddingBottom: insets.bottom,
          }}
        >
          {TABS.map((t) => {
            const selected = t.id === tab
            return (
              <Pressable
                key={t.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setTab(t.id)}
                style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text
                  style={[s.caption, selected && { color: colors.accentText, fontWeight: '600' }]}
                >
                  {t.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>
    </AppContext>
  )
}
