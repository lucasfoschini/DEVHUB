import type { ReactNode } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { space } from '@devhub/design-tokens'
import { useTheme } from './theme'

/** Scrollable screen with pull to refresh and a title. */
export function Screen(props: {
  title: string
  refreshing?: boolean
  onRefresh?: () => void
  children: ReactNode
}) {
  const { s, colors } = useTheme()
  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      refreshControl={
        props.onRefresh && (
          <RefreshControl
            refreshing={props.refreshing ?? false}
            onRefresh={props.onRefresh}
            tintColor={colors.textSecondary}
          />
        )
      }
    >
      <Text accessibilityRole="header" style={s.title}>
        {props.title}
      </Text>
      {props.children}
    </ScrollView>
  )
}

export function Card(props: { children: ReactNode }) {
  return <View style={useTheme().s.card}>{props.children}</View>
}

export function Button(props: {
  label: string
  onPress: () => void
  kind?: 'primary' | 'secondary'
  disabled?: boolean
  accessibilityLabel?: string
}) {
  const { s } = useTheme()
  const primary = props.kind !== 'secondary'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        primary ? s.primary : s.secondaryButton,
        { opacity: props.disabled ? 0.6 : pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={primary ? s.primaryText : s.body}>{props.label}</Text>
    </Pressable>
  )
}

/** Status shown as a dot and a word, never colour alone. */
export function Status(props: { color: string; label: string }) {
  const { s } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
      <View
        style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: props.color }}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text style={s.secondary}>{props.label}</Text>
    </View>
  )
}

/** Load error with the API's message; data already shown stays on screen. */
export function ErrorText({ error }: { error: string | null }) {
  const { s } = useTheme()
  if (!error) return null
  return (
    <Text accessibilityRole="alert" style={s.error}>
      {error}
    </Text>
  )
}
