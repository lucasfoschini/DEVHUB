import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, BackHandler, Pressable, Text, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import * as Haptics from 'expo-haptics'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Activity,
  Bell,
  ChevronLeft,
  Ellipsis,
  Folder,
  LayoutGrid,
  Sparkles,
  type LucideIcon,
} from 'lucide-react-native'
import { space } from '@devhub/design-tokens'
import {
  AppContext,
  useResource,
  type AppValue,
  type Me,
  type Pushed,
  type TabId,
} from './app-context'
import { ApiError, request, type Session } from './client'
import { AiScreen } from './screens/Ai'
import { AlertsScreen } from './screens/Alerts'
import { MonitorsScreen } from './screens/Monitors'
import { MoreScreen } from './screens/More'
import { OverviewScreen } from './screens/Overview'
import { ProjectsScreen } from './screens/Projects'
import { BrandMark, SignIn } from './screens/SignIn'
import { clearSession, loadSession, saveSession } from './storage'
import { ThemeContext, useSystemTheme, useTheme } from './theme'
import { ErrorText, Glass, Pill } from './ui'

/** MASTER_PLAN §26 navigation: Overview, Projects, Health, AI, More (prototype dock). */
const TABS: { id: TabId; label: string; icon: LucideIcon; Screen: () => React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid, Screen: OverviewScreen },
  { id: 'projects', label: 'Projetos', icon: Folder, Screen: ProjectsScreen },
  { id: 'health', label: 'Saúde', icon: Activity, Screen: MonitorsScreen },
  { id: 'ai', label: 'AI', icon: Sparkles, Screen: AiScreen },
  { id: 'more', label: 'Mais', icon: Ellipsis, Screen: MoreScreen },
]
const PUSHED: Record<Pushed, () => React.ReactNode> = { alerts: AlertsScreen }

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
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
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
        <SignIn onSignedIn={(session) => void saveSession(session).then(reload)} />
      </View>
    )
  }
  if (state.status === 'offline') {
    return (
      <View style={[s.screen, s.content, { paddingTop: insets.top + space[8] }]}>
        <Text style={s.largeTitle}>Sem conexão</Text>
        <ErrorText error={state.message} />
        <Text style={s.muted}>
          O celular precisa alcançar {state.session.url}. Na rede local, o computador deve estar
          rodando o DevHub com o servidor web aberto para a rede.
        </Text>
        <Pill kind="primary" block label="Tentar de novo" onPress={reload} />
        <Pill block label="Sair" onPress={() => void signOut(state.session)} />
      </View>
    )
  }
  return <Signed session={state.session} me={state.me} reloadMe={reload} signOut={signOut} />
}

/** Glass pill holding one icon button (prototype `.pill.glass`). */
function GlassIconButton(props: {
  icon: LucideIcon
  label: string
  onPress: () => void
  badge?: boolean
}) {
  const { colors } = useTheme()
  const Icon = props.icon
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      hitSlop={6}
    >
      <Glass
        style={{
          borderRadius: 999,
          width: 38,
          height: 38,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={18} strokeWidth={1.75} color={colors.textPrimary} />
        {props.badge && (
          <View
            style={{
              position: 'absolute',
              top: 8,
              right: 9,
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: colors.accentText,
            }}
          />
        )}
      </Glass>
    </Pressable>
  )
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
  const [pushed, setPushed] = useState<Pushed | null>(null)
  const { session, me, reloadMe, signOut } = props

  const api = useCallback(
    async <T,>(method: string, path: string, body?: unknown) => {
      try {
        return await request<T>(session, method, path, body)
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) void signOut()
        throw e
      }
    },
    [session, signOut],
  )

  // Android back closes a pushed screen before leaving the app.
  useEffect(() => {
    if (!pushed) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPushed(null)
      return true
    })
    return () => sub.remove()
  }, [pushed])

  const base = useMemo(
    () => ({
      session,
      me,
      reloadMe,
      api,
      signOut: () => void signOut(session),
      go: (t: TabId) => {
        setPushed(null)
        setTab(t)
      },
      push: (p: Pushed) => setPushed(p),
    }),
    [session, me, reloadMe, api, signOut],
  )

  return (
    <UnreadProvider base={base}>
      {(value) => {
        const Current = pushed ? PUSHED[pushed] : TABS.find((t) => t.id === tab)!.Screen
        return (
          <View style={[s.screen, { paddingTop: insets.top }]}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[3],
                paddingHorizontal: space[4],
                paddingVertical: space[2],
              }}
            >
              {pushed ? (
                <GlassIconButton
                  icon={ChevronLeft}
                  label="Voltar"
                  onPress={() => setPushed(null)}
                />
              ) : (
                <BrandMark size={34} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={[s.rowTitle, { fontSize: 16 }]} numberOfLines={1}>
                  DevHub
                </Text>
                <Text style={s.tiny} numberOfLines={1}>
                  {me.workspace.personal ? 'Workspace pessoal' : me.workspace.name}
                  {me.workspace.role === 'viewer' ? ' · somente leitura' : ''}
                </Text>
              </View>
              {pushed !== 'alerts' && (
                <GlassIconButton
                  icon={Bell}
                  label={value.unread ? `Alertas, ${value.unread} não lidos` : 'Alertas'}
                  badge={value.unread > 0}
                  onPress={() => setPushed('alerts')}
                />
              )}
            </View>

            {/* Keyed by workspace: switching remounts the screens, so no data crosses over. */}
            <View style={{ flex: 1 }} key={`${me.workspace.id}:${pushed ?? tab}`}>
              <Current />
            </View>

            <Glass
              style={{
                position: 'absolute',
                left: 10,
                right: 10,
                bottom: insets.bottom + 8,
                borderRadius: 999,
                padding: 5,
                flexDirection: 'row',
              }}
            >
              <View accessibilityRole="tablist" style={{ flexDirection: 'row', flex: 1 }}>
                {TABS.map((t) => {
                  const selected = !pushed && t.id === tab
                  const Icon = t.icon
                  const tint = selected ? colors.accentText : colors.textSecondary
                  return (
                    <Pressable
                      key={t.id}
                      accessibilityRole="tab"
                      accessibilityLabel={t.label}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        void Haptics.selectionAsync()
                        value.go(t.id)
                      }}
                      style={{
                        flex: 1,
                        minHeight: 50,
                        borderRadius: 999,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 3,
                        backgroundColor: selected ? colors.raised : 'transparent',
                      }}
                    >
                      <Icon size={20} strokeWidth={1.75} color={tint} />
                      <Text
                        style={{ fontSize: 10, color: tint, fontWeight: selected ? '600' : '500' }}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </Glass>
          </View>
        )
      }}
    </UnreadProvider>
  )
}

/** Unread count for the bell, refreshed with the same cadence as the screens. */
function UnreadProvider(props: {
  base: Omit<AppValue, 'unread' | 'refreshUnread'>
  children: (value: AppValue) => React.ReactNode
}) {
  const partial = useMemo<AppValue>(
    () => ({ ...props.base, unread: 0, refreshUnread: () => undefined }),
    [props.base],
  )
  return (
    <AppContext value={partial}>
      <WithUnread base={props.base}>{props.children}</WithUnread>
    </AppContext>
  )
}

function WithUnread(props: {
  base: Omit<AppValue, 'unread' | 'refreshUnread'>
  children: (value: AppValue) => React.ReactNode
}) {
  const unread = useResource<{ unread: number }>('/notifications?unread=true')
  const value = useMemo<AppValue>(
    () => ({ ...props.base, unread: unread.data?.unread ?? 0, refreshUnread: unread.reload }),
    [props.base, unread.data, unread.reload],
  )
  return <AppContext value={value}>{props.children(value)}</AppContext>
}
