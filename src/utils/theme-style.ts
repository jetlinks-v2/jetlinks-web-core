import {
  applyThemeColor,
  normalizeThemeColor,
  persistThemeColor
} from './theme-color'
import type { AliasToken } from 'ant-design-vue/es/theme/interface'
import { styleTokens } from '@/utils/theme-config'
import {
  ANTD_TOKEN_KEYS,
  type ThemeLayoutToken,
  type ThemeStyleCssVarName,
  type ThemeStyleCssVars,
  type ThemeStyleToken
} from './theme-style/types'
import { defaultThemeCssVars } from './theme-style/default-css-vars'

export type {
  ThemeLayoutToken,
  ThemeStyleCssVarName,
  ThemeStyleCssVars,
  ThemeStyleToken
} from './theme-style/types'

export const THEME_STYLE_KEY = 'jetlinks-theme-style'
export const DEFAULT_THEME_STYLE = 'light'
const legacyThemeStyleMap: Record<string, string> = {
  light: DEFAULT_THEME_STYLE,
  ai: DEFAULT_THEME_STYLE
}

const isDeprecatedThemeStyle = (style?: unknown) =>
  typeof style === 'string'
  && Object.prototype.hasOwnProperty.call(legacyThemeStyleMap, style)
  && legacyThemeStyleMap[style] !== style

export type ThemeStyleKey = keyof typeof themeStyleTokens

export const themeStyleTokens = styleTokens

export const themeStyleOptions = Object.entries(themeStyleTokens).map(([value, item]) => ({
  label: item.label,
  value
}))

export const normalizeThemeStyle = (style?: unknown): ThemeStyleKey => {
  if (typeof style === 'string') {
    const normalizedStyle = legacyThemeStyleMap[style] || style
    if (Object.prototype.hasOwnProperty.call(themeStyleTokens, normalizedStyle)) {
      return normalizedStyle as ThemeStyleKey
    }
  }

  return DEFAULT_THEME_STYLE
}

export const getThemeStyleToken = (style?: unknown): ThemeStyleToken => {
  return themeStyleTokens[normalizeThemeStyle(style)]
}

export const getThemeStylePrimaryColor = (style?: unknown) => {
  return normalizeThemeColor(getThemeStyleToken(style).colorPrimary)
}

export const getThemeStyleInitialColor = (style?: unknown, color?: string) => {
  const themeStyle = normalizeThemeStyle(style)
  const token = getThemeStyleToken(themeStyle)
  const tokenColor = getThemeStylePrimaryColor(themeStyle)
  const hasFixedPrimaryStates = Boolean(
    token.colorPrimaryHover ||
    token.colorPrimaryActive ||
    token.colorLinkHover ||
    token.colorLinkActive
  )

  return hasFixedPrimaryStates
    ? tokenColor
    : normalizeThemeColor(color) || tokenColor
}

export const getThemeStylePrimaryStateColors = (style?: unknown, color?: string) => {
  const token = getThemeStyleToken(style)
  const effectiveColor = isDeprecatedThemeStyle(style) ? undefined : color
  const primaryColor = normalizeThemeColor(effectiveColor) || normalizeThemeColor(token.colorPrimary)
  const primaryHover = normalizeThemeColor(token.colorPrimaryHover)
  const primaryActive = normalizeThemeColor(token.colorPrimaryActive)
  const primarySoft = normalizeThemeColor(token.cssVars?.['--primary-color-1'])
    || normalizeThemeColor(token.cssVars?.['--jet-theme-primary-soft'])
    || normalizeThemeColor(token.cssVars?.['--accent-soft'])
  const result: Partial<AliasToken> = {
    colorPrimary: primaryColor,
    colorLink: normalizeThemeColor(token.colorLink) || primaryColor
  }

  if (primarySoft || token.colorPrimaryBgHover) {
    result.colorPrimaryBgHover = normalizeThemeColor(token.colorPrimaryBgHover) || primarySoft
  }

  if (primaryHover || token.colorPrimaryBorderHover) {
    result.colorPrimaryBorderHover = normalizeThemeColor(token.colorPrimaryBorderHover) || primaryHover
  }

  if (primaryHover) {
    result.colorPrimaryHover = primaryHover
    result.colorPrimaryTextHover = normalizeThemeColor(token.colorPrimaryTextHover) || primaryHover
  } else if (token.colorPrimaryTextHover) {
    result.colorPrimaryTextHover = normalizeThemeColor(token.colorPrimaryTextHover)
  }

  if (primaryActive) {
    result.colorPrimaryActive = primaryActive
    result.colorPrimaryTextActive = normalizeThemeColor(token.colorPrimaryTextActive) || primaryActive
  } else if (token.colorPrimaryTextActive) {
    result.colorPrimaryTextActive = normalizeThemeColor(token.colorPrimaryTextActive)
  }

  if (token.colorPrimaryText) {
    result.colorPrimaryText = normalizeThemeColor(token.colorPrimaryText)
  }

  if (token.colorLinkHover || primaryHover) {
    result.colorLinkHover = normalizeThemeColor(token.colorLinkHover) || primaryHover
  }

  if (token.colorLinkActive || primaryActive) {
    result.colorLinkActive = normalizeThemeColor(token.colorLinkActive) || primaryActive
  }

  return result
}

const antdTokenKeySet = new Set<keyof AliasToken>(ANTD_TOKEN_KEYS)

export const pickAntdToken = (token: ThemeStyleToken): Partial<AliasToken> => {
  const result: Partial<AliasToken> = {}
  for (const key of ANTD_TOKEN_KEYS) {
    const val = token[key]
    if (val !== undefined) {
      result[key] = val as never
    }
  }
  return result
}

export const isAntdThemeTokenKey = (key: string): key is keyof AliasToken => {
  return antdTokenKeySet.has(key as keyof AliasToken)
}

const themeCssVarNames = new Set<ThemeStyleCssVarName>(Object.keys(defaultThemeCssVars) as ThemeStyleCssVarName[])

Object.values(themeStyleTokens).forEach((token) => {
  Object.keys(token.cssVars || {}).forEach((name) => {
    themeCssVarNames.add(name as ThemeStyleCssVarName)
  })
})

const getInitialThemeStyle = () => {
  try {
    return normalizeThemeStyle(localStorage.getItem(THEME_STYLE_KEY))
  } catch {
    return DEFAULT_THEME_STYLE
  }
}

const pxToRem = (px: number) => `${px / 16}rem`

export const getInitialThemeStyleConfig = () => {
  const style = getInitialThemeStyle()
  const token = getThemeStyleToken(style)

  return {
    style,
    token,
    color: normalizeThemeColor(token.colorPrimary)
  }
}

const resolveThemeColorStateOptions = (
  token: ThemeStyleToken,
  primaryStateColors: Partial<AliasToken>
) => {
  const primaryScale1 = normalizeThemeColor(token.cssVars?.['--primary-color-1'])
    || normalizeThemeColor(token.cssVars?.['--jet-theme-primary-soft'])
    || normalizeThemeColor(token.cssVars?.['--accent-soft'])
  const primaryScale2 = normalizeThemeColor(token.cssVars?.['--primary-color-2'])
    || normalizeThemeColor(token.cssVars?.['--jet-theme-primary-2'])

  return {
    hover: primaryStateColors.colorPrimaryHover,
    active: primaryStateColors.colorPrimaryActive,
    soft: primaryScale1,
    scale1: primaryScale1,
    scale2: primaryScale2,
    link: primaryStateColors.colorLink,
    linkHover: primaryStateColors.colorLinkHover,
    linkActive: primaryStateColors.colorLinkActive
  }
}

export const applyThemeStyle = (style?: unknown, color?: string) => {
  const themeStyle = normalizeThemeStyle(style)
  const token = getThemeStyleToken(themeStyle)
  const effectiveColor = isDeprecatedThemeStyle(style) ? undefined : color
  const primaryColor = normalizeThemeColor(effectiveColor) || normalizeThemeColor(token.colorPrimary)
  let themeColor = ''
  const primaryStateColors = getThemeStylePrimaryStateColors(themeStyle, primaryColor)
  const colorStateOptions = resolveThemeColorStateOptions(token, primaryStateColors)
  const textColor = token.colorText
  const textColorSecondary = token.colorTextSecondary
  const textColorDisabled = token.cssVars?.['--text-color-disabled']
    || token.cssVars?.['--jet-theme-text-disabled']
    || token.colorTextSecondary
    || '#9CA3AF'

  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.dataset.themeStyle = themeStyle
    const rootStyle = root.style
    rootStyle.setProperty('--jet-theme-bg-base', token.colorBgBase)
    rootStyle.setProperty('--jet-theme-bg-layout', token.colorBgLayout)
    rootStyle.setProperty('--jet-theme-bg-container', token.colorBgContainer)
    rootStyle.setProperty('--jet-theme-bg-base', token.colorBgElevated)
    rootStyle.setProperty('--jet-theme-success', token.colorSuccess || '#52C41A')
    rootStyle.setProperty('--jet-theme-warning', token.colorWarning || '#FAAD14')
    rootStyle.setProperty('--jet-theme-error', token.colorError || '#FF4D4F')
    rootStyle.setProperty('--jet-theme-border', token.colorBorder)
    rootStyle.setProperty('--jet-theme-border-secondary', token.colorBorderSecondary)
    // rootStyle.setProperty('--jet-theme-radius', pxToRem(token.borderRadius))
    // rootStyle.setProperty('--jet-theme-radius-lg', pxToRem(token.borderRadiusLG || token.borderRadius))
    // rootStyle.setProperty('--jet-theme-radius-sm', pxToRem(token.borderRadiusSM || token.borderRadius))
    rootStyle.setProperty('--jet-theme-shadow', token.boxShadow || 'none')
    rootStyle.setProperty('--jet-theme-shadow-secondary', token.boxShadowSecondary || 'none')
    rootStyle.setProperty('--jet-theme-font-family', token.fontFamily || 'AliRegular, sans-serif')

    themeCssVarNames.forEach((name) => {
      const value = defaultThemeCssVars[name]
      if (value === undefined) {
        rootStyle.removeProperty(name)
      } else {
        rootStyle.setProperty(name, value)
      }
    })

    rootStyle.setProperty('--text-color', textColor)
    rootStyle.setProperty('--text-color-secondary', textColorSecondary)
    rootStyle.setProperty('--text-color-disabled', textColorDisabled)
    rootStyle.setProperty('--jet-theme-text-title', 'var(--text-color)')
    rootStyle.setProperty('--jet-theme-text', 'var(--text-color)')
    rootStyle.setProperty('--jet-theme-text-secondary', 'var(--text-color-secondary)')
    rootStyle.setProperty('--jet-theme-text-description', 'var(--text-color-secondary)')
    rootStyle.setProperty('--jet-theme-text-disabled', 'var(--text-color-disabled)')

    themeColor = applyThemeColor(primaryColor, colorStateOptions)

    Object.entries(token.cssVars || {}).forEach(([name, value]) => {
      if (value !== undefined) {
        rootStyle.setProperty(name, value)
      }
    })
  } else {
    themeColor = applyThemeColor(primaryColor, colorStateOptions)
  }

  return {
    style: themeStyle,
    color: themeColor,
    token
  }
}

export const persistThemeStyle = (style: string, color?: string) => {
  const result = applyThemeStyle(style, color)

  try {
    localStorage.setItem(THEME_STYLE_KEY, result.style)
  } catch {
    // ignore
  }

  if (color || isDeprecatedThemeStyle(style)) {
    const primaryStateColors = getThemeStylePrimaryStateColors(result.style, result.color)
    persistThemeColor(result.color, resolveThemeColorStateOptions(result.token, primaryStateColors))
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jetlinks-theme-style-changed', {
      detail: result
    }))
  }

  return result
}
