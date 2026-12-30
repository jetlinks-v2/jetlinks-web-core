import theme from '@theme-config'
import { LIGHT_THEME_PALETTE } from './theme-config/palette'

export const THEME_COLOR_KEY = 'jetlinks-theme-color'
export const DEFAULT_THEME_COLOR = LIGHT_THEME_PALETTE.primary.base

const hexColorReg = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export const PRIMARY_RUNTIME_CSS_VAR_NAMES = [
  '--primary-color',
  '--primary-color-hover',
  '--primary-color-active',
  '--primary-color-soft',
  '--primary-color-2',
  '--color-link',
  '--color-link-hover',
  '--color-link-active',
] as const

export interface ThemeColorStateOptions {
  hover?: string
  active?: string
  soft?: string
  scale1?: string
  scale2?: string
  link?: string
  linkHover?: string
  linkActive?: string
}

const expandHexColor = (color: string) => {
  const normalized = color.trim()
  if (!hexColorReg.test(normalized)) return ''

  if (normalized.length === 4) {
    const [, r, g, b] = normalized
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
  }

  return normalized.toUpperCase()
}

export const normalizeThemeColor = (color?: unknown) => {
  return typeof color === 'string' ? expandHexColor(color) : ''
}

const hexToRgb = (color: string) => ({
  r: Number.parseInt(color.slice(1, 3), 16),
  g: Number.parseInt(color.slice(3, 5), 16),
  b: Number.parseInt(color.slice(5, 7), 16)
})

const componentToHex = (value: number) => {
  return Math.round(value).toString(16).padStart(2, '0')
}

const mixColor = (color: string, target: string, ratio: number) => {
  const sourceRgb = hexToRgb(color)
  const targetRgb = hexToRgb(target)
  const next = {
    r: sourceRgb.r * (1 - ratio) + targetRgb.r * ratio,
    g: sourceRgb.g * (1 - ratio) + targetRgb.g * ratio,
    b: sourceRgb.b * (1 - ratio) + targetRgb.b * ratio
  }

  return `#${componentToHex(next.r)}${componentToHex(next.g)}${componentToHex(next.b)}`.toUpperCase()
}

const getDefaultThemeColor = () => {
  return normalizeThemeColor(theme.colorPrimary) || DEFAULT_THEME_COLOR
}

export const getInitialThemeColor = () => {
  try {
    const storedColor = normalizeThemeColor(localStorage.getItem(THEME_COLOR_KEY))
    if (storedColor) return storedColor
  } catch {
    // ignore
  }

  return getDefaultThemeColor()
}

/** 清理运行时写入 <html> 行内的自定义主色覆盖，恢复由 CSS 样式表驱动。 */
export const clearThemeColorOverrides = () => {
  if (typeof document === 'undefined') return
  const rootStyle = document.documentElement.style
  for (const name of PRIMARY_RUNTIME_CSS_VAR_NAMES) {
    rootStyle.removeProperty?.(name)
  }
}

/**
 * 仅向 :root 行内写入最小核心主色（及显式指定的链接色）变量集；
 * --jet-theme-primary*、--ant-*、--accent 等兼容别名由 src/styles/tokens-compat.css 在 :root 自动联动。
 */
export const applyThemeColor = (color?: string, stateColors: ThemeColorStateOptions = {}) => {
  const themeColor = normalizeThemeColor(color) || getDefaultThemeColor()
  const themeColorHover = normalizeThemeColor(stateColors.hover) || mixColor(themeColor, '#FFFFFF', 0.18)
  const themeColorActive = normalizeThemeColor(stateColors.active) || mixColor(themeColor, '#000000', 0.12)
  const themeColorSoft = normalizeThemeColor(stateColors.scale1)
    || normalizeThemeColor(stateColors.soft)
    || mixColor(themeColor, '#FFFFFF', 0.92)
  const themeColorScale2 = normalizeThemeColor(stateColors.scale2) || mixColor(themeColor, '#FFFFFF', 0.72)
  const themeLinkColor = normalizeThemeColor(stateColors.link)
  const themeLinkColorHover = normalizeThemeColor(stateColors.linkHover)
  const themeLinkColorActive = normalizeThemeColor(stateColors.linkActive)

  if (typeof document !== 'undefined') {
    const rootStyle = document.documentElement.style
    rootStyle.setProperty('--primary-color', themeColor)
    rootStyle.setProperty('--primary-color-hover', themeColorHover)
    rootStyle.setProperty('--primary-color-active', themeColorActive)
    rootStyle.setProperty('--primary-color-soft', themeColorSoft)
    rootStyle.setProperty('--primary-color-2', themeColorScale2)
    if (themeLinkColor) {
      rootStyle.setProperty('--color-link', themeLinkColor)
    }
    if (themeLinkColorHover) {
      rootStyle.setProperty('--color-link-hover', themeLinkColorHover)
    }
    if (themeLinkColorActive) {
      rootStyle.setProperty('--color-link-active', themeLinkColorActive)
    }
  }

  return themeColor
}

export const persistThemeColor = (color: string, stateColors: ThemeColorStateOptions = {}) => {
  const themeColor = applyThemeColor(color, stateColors)

  try {
    localStorage.setItem(THEME_COLOR_KEY, themeColor)
  } catch {
    // ignore
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jetlinks-theme-color-changed', {
      detail: { color: themeColor }
    }))
  }

  return themeColor
}
