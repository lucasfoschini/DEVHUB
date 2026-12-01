import { createContext, use } from 'react'
import { StyleSheet, useColorScheme } from 'react-native'
import { radius, space, themes, typeScale, type ThemeColors } from '@devhub/design-tokens'

/** Same tokens as the web app (packages/design-tokens). Text runs one step larger than on the
 *  desktop: body uses the callout size so it stays readable at arm's length. */
function text(step: keyof typeof typeScale, color: string) {
  const [fontSize, lineHeight, weight, tracking] = typeScale[step]
  return {
    fontSize,
    lineHeight,
    fontWeight: String(weight) as '400',
    letterSpacing: tracking * fontSize,
    color,
  }
}

export function makeTheme(colors: ThemeColors) {
  return {
    colors,
    s: StyleSheet.create({
      screen: { flex: 1, backgroundColor: colors.canvas },
      content: { padding: space[4], gap: space[4] },
      card: {
        backgroundColor: colors.surface,
        borderColor: colors.borderSubtle,
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: radius.surface,
        padding: space[4],
        gap: space[2],
      },
      row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
      title: text('title2', colors.textPrimary),
      headline: text('headline', colors.textPrimary),
      body: text('callout', colors.textPrimary),
      secondary: text('body', colors.textSecondary),
      caption: text('footnote', colors.textSecondary),
      error: text('callout', colors.error),
      input: {
        ...text('callout', colors.textPrimary),
        minHeight: 44,
        borderColor: colors.borderControl,
        borderWidth: 1,
        borderRadius: radius.control,
        paddingHorizontal: space[3],
        backgroundColor: colors.canvas,
      },
      primary: {
        minHeight: 44,
        borderRadius: radius.control,
        backgroundColor: colors.actionPrimary,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space[4],
      },
      primaryText: { ...text('callout', colors.actionPrimaryFg), fontWeight: '600' },
      secondaryButton: {
        minHeight: 44,
        borderRadius: radius.control,
        borderColor: colors.borderControl,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space[4],
      },
    }),
  }
}

export type Theme = ReturnType<typeof makeTheme>

const dark = makeTheme(themes.dark)
const light = makeTheme(themes.light)

export function useSystemTheme() {
  return useColorScheme() === 'light' ? light : dark
}

export const ThemeContext = createContext<Theme>(dark)
export const useTheme = () => use(ThemeContext)
