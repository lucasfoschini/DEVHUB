import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native'
import { isInsecureRemote, normalizeUrl, signIn, type Session } from '../client'
import { lastUrl } from '../storage'
import { useTheme } from '../theme'
import { Button, ErrorText } from '../ui'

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

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.content, { paddingTop: 64 }]}>
        <Text accessibilityRole="header" style={s.title}>
          DevHub
        </Text>
        <Text style={s.secondary}>Entre com a mesma conta do app web.</Text>
        <View style={{ gap: 6 }}>
          <Text nativeID="url-label" style={s.caption}>
            Endereço do DevHub
          </Text>
          <TextInput
            accessibilityLabelledBy="url-label"
            accessibilityLabel="Endereço do DevHub"
            style={s.input}
            value={url}
            onChangeText={setUrl}
            placeholder="192.168.0.10:5173 ou devhub.seudominio.com"
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          {insecure && (
            <Text accessibilityRole="alert" style={[s.caption, { color: colors.warning }]}>
              Sem https fora da rede local, a senha trafega sem criptografia.
            </Text>
          )}
        </View>
        <View style={{ gap: 6 }}>
          <Text style={s.caption}>E-mail</Text>
          <TextInput
            accessibilityLabel="E-mail"
            style={s.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={s.caption}>Senha</Text>
          <TextInput
            accessibilityLabel="Senha"
            style={s.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            onSubmitEditing={() => void submit()}
          />
        </View>
        <ErrorText error={error} />
        <Button
          label={busy ? 'Entrando…' : 'Entrar'}
          disabled={busy || !url || !email || !password}
          onPress={() => void submit()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
