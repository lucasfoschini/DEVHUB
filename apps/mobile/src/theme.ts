import { createContext, use } from 'react'
import { StyleSheet, useColorScheme } from 'react-native'
import { glassAlpha, radius, space, themes, type ThemeColors } from '@devhub/design-tokens'

/** `#RRGGBB` plus an opacity percentage, for glass fills. */
export const withAlpha = (hex: string, pct: number) =>
  `${hex}${Math.round((pct / 100) * 255)
    .toString(16)
    .padStart(2, '0')}`

/** Same tokens as the web app (packages/design-tokens), laid out like the "iPhone" mode of
 *  references/prototypes/devhub-liquid-glass-27.html: large title, divided metric grid, list
 *  rows with icon tiles, pill buttons and a floating glass tab bar. */
export function makeTheme(colors: ThemeColors, dark: boolean) {
  return {
    dark,
    colors,
    glassFill: withAlpha(colors.glassBase, glassAlpha.balanced.regular),
    shine: dark ? '#FFFFFF24' : '#FFFFFFB0',
    s: StyleSheet.create({
      screen: { flex: 1, backgroundColor: colors.canvas },
      content: { paddingHorizontal: space[4], paddingTop: space[2], gap: space[5] },
      largeTitle: {
        fontSize: 30,
        lineHeight: 36,
        fontWeight: '600',
        letterSpacing: -1.2,
        color: colors.textPrimary,
      },
      subtitle: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, marginTop: space[1] },
      sectionTitle: {
        fontSize: 17,
        lineHeight: 22,
        fontWeight: '600',
        letterSpacing: -0.3,
        color: colors.textPrimary,
      },
      rowTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.textPrimary },
      body: { fontSize: 15, lineHeight: 21, color: colors.textPrimary },
      muted: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
      tiny: { fontSize: 12, lineHeight: 16, color: colors.textSecondary },
      error: { fontSize: 14, lineHeight: 20, color: colors.error },
      num: {
        fontSize: 26,
        lineHeight: 32,
        fontWeight: '600',
        letterSpacing: -1,
        color: colors.textPrimary,
        fontVariant: ['tabular-nums'],
        marginVertical: space[1],
      },
      panel: {
        backgroundColor: colors.surface,
        borderColor: colors.borderSubtle,
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: 11,
        paddingHorizontal: space[4],
        paddingVertical: space[1],
      },
      divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderSubtle },
      input: {
        fontSize: 15,
        color: colors.textPrimary,
        minHeight: 46,
        borderColor: colors.borderSubtle,
        borderWidth: 1,
        borderRadius: radius.control,
        paddingHorizontal: space[3],
        backgroundColor: colors.raised,
      },
    }),
  }
}

export type Theme = ReturnType<typeof makeTheme>

const darkTheme = makeTheme(themes.dark, true)
const lightTheme = makeTheme(themes.light, false)

export function useSystemTheme() {
  return useColorScheme() === 'light' ? lightTheme : darkTheme
}

export const ThemeContext = createContext<Theme>(darkTheme)
export const useTheme = () => use(ThemeContext)
