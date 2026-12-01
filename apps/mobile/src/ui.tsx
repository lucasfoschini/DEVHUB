import { useEffect, useState, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { BlurView } from 'expo-blur'
import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import { space } from '@devhub/design-tokens'
import { useTheme } from './theme'

/** Space kept below scroll content so nothing essential sits under the floating tab bar. */
export const TAB_BAR_CLEARANCE = 96

/** Glass for the navigation layer only (tab bar, top pills). Opaque surface when the system
 *  asks for reduced transparency. */
export function Glass(props: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { colors, glassFill, shine, dark } = useTheme()
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    // iOS reports the setting; Android always answers false; react-native-web lacks the API.
    if (typeof AccessibilityInfo.isReduceTransparencyEnabled !== 'function') return
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setReduce)
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce)
    return () => sub.remove()
  }, [])
  const frame: ViewStyle = {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    borderTopColor: shine,
  }
  if (reduce) {
    return (
      <View style={[frame, { backgroundColor: colors.surface }, props.style]}>
        {props.children}
      </View>
    )
  }
  return (
    <BlurView
      intensity={40}
      tint={dark ? 'dark' : 'light'}
      style={[frame, { backgroundColor: glassFill }, props.style]}
    >
      {props.children}
    </BlurView>
  )
}

/** Scrollable screen: large title, optional subtitle and action, pull to refresh. */
export function Screen(props: {
  title: string
  subtitle?: string
  action?: ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  children: ReactNode
}) {
  const { s, colors } = useTheme()
  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={[s.content, { paddingBottom: TAB_BAR_CLEARANCE }]}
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
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={s.largeTitle}>
            {props.title}
          </Text>
          {props.subtitle && <Text style={s.subtitle}>{props.subtitle}</Text>}
        </View>
        {props.action}
      </View>
      {props.children}
    </ScrollView>
  )
}

export function Section(props: { title: string; action?: ReactNode; children: ReactNode }) {
  const { s } = useTheme()
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={s.sectionTitle}>
          {props.title}
        </Text>
        {props.action}
      </View>
      {props.children}
    </View>
  )
}

/** 2×2 metrics separated by hairlines, as in the prototype's phone layout (no cards). */
export function Metrics(props: {
  items: { label: string; value: string; caption?: string; tone?: string }[]
}) {
  const { s, colors } = useTheme()
  const line = { borderColor: colors.borderSubtle }
  return (
    <View
      style={[
        { flexDirection: 'row', flexWrap: 'wrap' },
        line,
        { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      {props.items.map((m, i) => (
        <View
          key={m.label}
          accessible
          accessibilityLabel={`${m.label}: ${m.value}${m.caption ? `, ${m.caption}` : ''}`}
          style={[
            { width: '50%', paddingVertical: space[4], paddingRight: space[3] },
            i % 2 === 0
              ? { borderRightWidth: StyleSheet.hairlineWidth, ...line }
              : { paddingLeft: space[4] },
            i < 2 && { borderBottomWidth: StyleSheet.hairlineWidth, ...line },
          ]}
        >
          <Text style={s.tiny}>{m.label}</Text>
          <Text style={[s.num, m.tone ? { color: m.tone } : null]}>{m.value}</Text>
          {m.caption && <Text style={s.tiny}>{m.caption}</Text>}
        </View>
      ))}
    </View>
  )
}

export function IconTile({ icon: Icon, color }: { icon: LucideIcon; color?: string }) {
  const { colors } = useTheme()
  return (
    <View
      style={{
        width: 32,
        height: 32,
        borderRadius: 9,
        backgroundColor: colors.raised,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={16} strokeWidth={1.75} color={color ?? colors.textSecondary} />
    </View>
  )
}

/** List row: icon tile, title, subtitle, trailing content; hairline below except the last. */
export function Row(props: {
  icon?: LucideIcon
  iconColor?: string
  leading?: ReactNode
  title: string
  subtitle?: string
  trailing?: ReactNode
  onPress?: () => void
  last?: boolean
  accessibilityLabel?: string
  accessibilityHint?: string
}) {
  const { s, colors } = useTheme()
  const body = (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: 13 },
        !props.last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.borderSubtle,
        },
      ]}
    >
      {props.leading ?? (props.icon && <IconTile icon={props.icon} color={props.iconColor} />)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.rowTitle} numberOfLines={1}>
          {props.title}
        </Text>
        {props.subtitle ? (
          <Text style={s.muted} numberOfLines={2}>
            {props.subtitle}
          </Text>
        ) : null}
      </View>
      {props.trailing}
      {props.onPress && <ChevronRight size={14} color={colors.textTertiary} />}
    </View>
  )
  if (!props.onPress) return body
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityHint={props.accessibilityHint}
      onPress={props.onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {body}
    </Pressable>
  )
}

/** Pill button: lime primary or raised secondary, as in the prototype. */
export function Pill(props: {
  label: string
  onPress: () => void
  kind?: 'primary' | 'secondary'
  icon?: LucideIcon
  disabled?: boolean
  accessibilityLabel?: string
  block?: boolean
}) {
  const { colors } = useTheme()
  const primary = props.kind === 'primary'
  const fg = primary ? colors.actionPrimaryFg : colors.textPrimary
  const Icon = props.icon
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      hitSlop={6}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          minHeight: primary || props.block ? 44 : 32,
          paddingHorizontal: primary ? 16 : 12,
          borderRadius: 999,
          backgroundColor: primary ? colors.actionPrimary : colors.raised,
          borderWidth: primary ? 0 : StyleSheet.hairlineWidth,
          borderColor: colors.borderSubtle,
          opacity: props.disabled ? 0.55 : pressed ? 0.8 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        props.block && { alignSelf: 'stretch' },
      ]}
    >
      {Icon && <Icon size={14} strokeWidth={2} color={fg} />}
      <Text style={{ color: fg, fontSize: primary ? 15 : 13, fontWeight: primary ? '600' : '500' }}>
        {props.label}
      </Text>
    </Pressable>
  )
}

/** Status as a dot and a word, never colour alone. */
export function Status(props: { color: string; label: string }) {
  const { s } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View
        style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: props.color }}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text style={s.tiny}>{props.label}</Text>
    </View>
  )
}

/** Load error with the API's message; data already on screen stays. */
export function ErrorText({ error }: { error: string | null }) {
  const { s } = useTheme()
  if (!error) return null
  return (
    <Text accessibilityRole="alert" style={s.error}>
      {error}
    </Text>
  )
}

/** Empty state inside a solid panel. */
export function Empty({ children }: { children: string }) {
  const { s } = useTheme()
  return (
    <View style={[s.panel, { paddingVertical: space[4] }]}>
      <Text style={s.muted}>{children}</Text>
    </View>
  )
}

/** Project initial on a raised tile (prototype `.projecticon`, without invented colours). */
export function LetterTile({ name }: { name: string }) {
  const { colors } = useTheme()
  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: colors.raised,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.accentText }}>
        {name.slice(0, 1).toUpperCase()}
      </Text>
    </View>
  )
}
