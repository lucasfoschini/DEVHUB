import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native'
import { Terminal } from 'lucide-react-native'
import { space } from '@devhub/design-tokens'
import { isInsecureRemote, normalizeUrl, signIn, type Session } from '../client'
import { lastUrl } from '../storage'
import { useTheme } from '../theme'
import { ErrorText, Pill } from '../ui'

/** Brand tile from the visual identity (lime square with the terminal mark). */
export function BrandMark({ size = 56 }: { size?: number }) {
  const { colors, shine } = useTheme()
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: colors.brand,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: shine,
      }}
    >
      <Terminal size={size * 0.5} color={colors.onBrand} strokeWidth={2.25} />
    </View>
  )
}

export function SignIn({ onSignedIn }: { onSignedIn: (session: Session) => void }) {
  const { s, colors } = useTheme()
  const [url, setUrl] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void lastUrl().then((u) => u && setUrl(u))
  }, [])

  const origin = normalizeUrl(url)
  const insecure = origin !== null && isInsecureRemote(origin)

  async function submit() {
    if (!origin) return setError('Endereço inválido.')
    setBusy(true)
    setError(null)
    try {
      onSignedIn(await signIn(origin, email.trim(), password))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const field = (label: string, input: React.ReactNode) => (
    <View style={{ gap: 6 }}>
      <Text style={[s.tiny, { fontWeight: '600' }]}>{label}</Text>
      {input}
    </View>
  )

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[s.content, { paddingTop: space[10], gap: space[4] }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: 'center', gap: space[3], marginBottom: space[4] }}>
          <BrandMark />
          <Text style={[s.largeTitle, { fontSize: 24 }]}>DevHub.</Text>
          <Text style={s.muted}>Entre com a mesma conta do app web.</Text>
        </View>
        {field(
          'Endereço do DevHub',
          <TextInput
            accessibilityLabel="Endereço do DevHub"
            style={s.input}
            value={url}
            onChangeText={setUrl}
            placeholder="192.168.0.10:5173"
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />,
        )}
        {insecure && (
          <Text accessibilityRole="alert" style={[s.tiny, { color: colors.warning }]}>
            Sem https fora da rede local, a senha trafega sem criptografia.
          </Text>
        )}
        {field(
          'E-mail',
          <TextInput
            accessibilityLabel="E-mail"
            style={s.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />,
        )}
        {field(
          'Senha',
          <TextInput
            accessibilityLabel="Senha"
            style={s.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            onSubmitEditing={() => void submit()}
          />,
        )}
        <ErrorText error={error} />
        <Pill
          kind="primary"
          block
          label={busy ? 'Entrando…' : 'Entrar'}
          disabled={busy || !url || !email || !password}
          onPress={() => void submit()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
