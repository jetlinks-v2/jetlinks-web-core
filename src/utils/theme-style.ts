import {
  applyThemeColor,
  clearThemeColorOverrides,
  normalizeThemeColor,
  persistThemeColor,
  PRIMARY_RUNTIME_CSS_VAR_NAMES,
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
  const primarySoft = normalizeThemeColor(token.cssVars?.['--primary-color-soft'])
    || normalizeThemeColor(token.cssVars?.['--primary-color-1'])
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

const themeCssVarNames = new Set<ThemeStyleCssVarName>([
  ...(Object.keys(defaultThemeCssVars) as ThemeStyleCssVarName[]),
  ...((PRIMARY_RUNTIME_CSS_VAR_NAMES || []) as readonly ThemeStyleCssVarName[]),
])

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
  const primaryScale1 = normalizeThemeColor(token.cssVars?.['--primary-color-soft'])
    || normalizeThemeColor(token.cssVars?.['--primary-color-1'])
    || normalizeThemeColor(token.colorPrimaryBg)
  const primaryScale2 = normalizeThemeColor(token.cssVars?.['--primary-color-2'])
    || normalizeThemeColor(token.colorPrimaryBorder)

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

/**
 * 切换全局主题样式：
 * - 默认 light / dark 仅写入 data-theme-style 并清理残留行内变量，由 CSS 样式表驱动全量 Token（0 行内污染）；
 * - 仅当传入不同于当前主题默认主色的自定义颜色时，才向 :root 行内写入最小核心主色变量集。
 */
export const applyThemeStyle = (style?: unknown, color?: string) => {
  const themeStyle = normalizeThemeStyle(style)
  const token = getThemeStyleToken(themeStyle)
  const defaultPrimary = normalizeThemeColor(token.colorPrimary)
  const effectiveColor = isDeprecatedThemeStyle(style) ? undefined : color
  const primaryColor = normalizeThemeColor(effectiveColor) || defaultPrimary
  const isCustomPrimary = Boolean(primaryColor && defaultPrimary && primaryColor !== defaultPrimary)
  const primaryStateColors = getThemeStylePrimaryStateColors(themeStyle, primaryColor)
  const colorStateOptions = resolveThemeColorStateOptions(token, primaryStateColors)

  let themeColor = primaryColor

  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.dataset.themeStyle = themeStyle
    const rootStyle = root.style

    if (typeof clearThemeColorOverrides === 'function') {
      clearThemeColorOverrides()
    }
    themeCssVarNames.forEach((name) => {
      rootStyle.removeProperty?.(name)
    })

    if (isCustomPrimary) {
      themeColor = applyThemeColor(primaryColor, colorStateOptions)
    }
  } else if (isCustomPrimary) {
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
    const defaultPrimary = normalizeThemeColor(result.token.colorPrimary)
    if (result.color === defaultPrimary && typeof clearThemeColorOverrides === 'function') {
      clearThemeColorOverrides()
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jetlinks-theme-style-changed', {
      detail: result
    }))
  }

  return result
}
