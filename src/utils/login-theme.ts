import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import {
  DEFAULT_THEME_STYLE,
  getThemeStylePrimaryColor,
  getThemeStylePrimaryStateColors,
  getThemeStyleToken,
  pickAntdToken,
  type ThemeStyleKey,
  type ThemeStyleToken,
} from './theme-style'

export const LOGIN_THEME_ROUTE_NAMES = new Set(['Login', 'SystemLogin'])
export const LOGIN_THEME_ROUTE_PATHS = new Set(['/login', '/system/login'])

export interface ActiveThemeSelection {
  style: ThemeStyleKey
  token: ThemeStyleToken
  color: string
}

const normalizeRoutePath = (rawPath: string): string => {
  const pathWithoutQuery = rawPath.split(/[?#]/)[0] || ''
  return pathWithoutQuery.replace(/\/+$/, '') || '/'
}

/**
 * 判断当前路由是否处于登录页；路由尚未就绪时通过 location.hash 兜底，避免首屏闪现应用内主题色。
 */
export const isLoginThemeRoute = (
  route: { name?: unknown; path?: string; matched?: unknown[] },
  locationHash?: string,
): boolean => {
  if (route.matched && route.matched.length > 0) {
    return (
      LOGIN_THEME_ROUTE_NAMES.has(String(route.name || ''))
      || LOGIN_THEME_ROUTE_PATHS.has(normalizeRoutePath(route.path || ''))
    )
  }

  const hash = locationHash ?? (typeof window !== 'undefined' ? window.location.hash : '')
  if (!hash) return false
  const rawPath = hash.startsWith('#') ? hash.slice(1) : hash
  return LOGIN_THEME_ROUTE_PATHS.has(normalizeRoutePath(rawPath))
}

/** 获取登录页固定的默认浅色主题配置，不受应用内换肤或主题色修改影响。 */
export const getFixedLoginTheme = (): ActiveThemeSelection => {
  const style = DEFAULT_THEME_STYLE
  return {
    style,
    token: getThemeStyleToken(style),
    color: getThemeStylePrimaryColor(style),
  }
}

/**
 * 解析当前页面应生效的主题：登录页固定使用默认主题，其余页面跟随用户/系统主题。
 */
export const resolveActiveTheme = (options: {
  isLoginRoute: boolean
  themeStyle: ThemeStyleKey
  themeStyleToken: ThemeStyleToken
  themeColor: string
}): ActiveThemeSelection => {
  if (options.isLoginRoute) {
    return getFixedLoginTheme()
  }

  return {
    style: options.themeStyle,
    token: options.themeStyleToken,
    color: options.themeColor,
  }
}

/** 生成用于局部预览容器（如外观预览）的固定登录页 AntD 主题配置。 */
export const buildFixedLoginAntdTheme = (algorithm: ThemeConfig['algorithm']): ThemeConfig => {
  const fixed = getFixedLoginTheme()
  return {
    algorithm,
    token: {
      ...pickAntdToken(fixed.token),
      ...getThemeStylePrimaryStateColors(fixed.style, fixed.color),
    },
  }
}

const FIXED_LOGIN_PREVIEW_SHELL_VARS: Record<string, string> = {
  '--shell-canvas': '#f7f7f7',
  '--shell-surface': 'rgb(255 255 255 / 0.96)',
  '--shell-surface-solid': '#ffffff',
  '--shell-surface-subtle': '#f9f9f9',
  '--shell-control-bg': '#f2f2f2',
  '--shell-control-hover': '#e8e8e8',
  '--shell-control-border': '#e2e2e2',
  '--shell-divider': '#eaeaea',
  '--shell-btn-primary-bg': '#111113',
  '--shell-btn-primary-hover': '#27272a',
  '--shell-btn-primary-active': '#09090b',
  '--shell-btn-primary-ink': '#ffffff',
  '--shell-ink-1': '#0d0d0d',
  '--shell-ink-brand': '#0d0d0d',
  '--shell-ink-2': '#5d5d5d',
  '--shell-ink-tertiary': '#6e6e6e',
  '--shell-ink-muted': '#8f8f8f',
  '--shell-ink-placeholder': '#a3a3a3',
  '--shadow-shell-menu': '0 12px 32px rgb(0 0 0 / 0.10)',
  '--shadow-shell-tab-active': '0 1px 2px rgb(0 0 0 / 0.08)',
}

/**
 * 为应用内登录外观预览提供与真实登录页一致的默认 CSS 变量，隔绝暗黑/AI 等外层主题变量渗透。
 */
export const getFixedLoginPreviewCssVars = (): Record<string, string> => {
  const fixed = getFixedLoginTheme()
  const stateColors = getThemeStylePrimaryStateColors(fixed.style, fixed.color)
  const primary = stateColors.colorPrimary || fixed.color
  const primaryHover = stateColors.colorPrimaryHover || primary
  const primaryActive = stateColors.colorPrimaryActive || primary
  const primarySoft = fixed.token.cssVars?.['--primary-color-1'] || '#F2F2F2'
  const primaryScale2 = fixed.token.cssVars?.['--primary-color-2'] || '#E5E5E5'

  return {
    ...FIXED_LOGIN_PREVIEW_SHELL_VARS,
    '--primary-color': primary,
    '--primary-color-1': primarySoft,
    '--primary-color-2': primaryScale2,
    '--primary-color-hover': primaryHover,
    '--primary-color-active': primaryActive,
    '--jet-theme-primary': primary,
    '--jet-theme-primary-1': primarySoft,
    '--jet-theme-primary-2': primaryScale2,
    '--jet-theme-primary-hover': primaryHover,
    '--jet-theme-primary-active': primaryActive,
    '--jet-theme-primary-soft': primarySoft,
    '--ant-primary-color': primary,
    '--ant-color-primary': primary,
    '--ant-color-link': stateColors.colorLink || primary,
  }
}
