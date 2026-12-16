import { DEFAULT_THEME_COLOR, normalizeThemeColor } from '@/utils/theme-color'
import theme from '@theme-config'
import type { ThemeStyleToken } from './theme-style/types'
import { createLightThemeToken } from './theme-config/light'
import { darkThemeToken } from './theme-config/dark'
import { aiThemeToken } from './theme-config/ai'

const lightPrimaryColor = normalizeThemeColor(theme.colorPrimary) || DEFAULT_THEME_COLOR

export const styleTokens = {
  light: createLightThemeToken(lightPrimaryColor),
  dark: darkThemeToken,
  ai: aiThemeToken
} satisfies Record<string, ThemeStyleToken>
