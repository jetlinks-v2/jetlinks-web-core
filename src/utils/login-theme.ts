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
  '--shell-canvas': '#f6f5fa',
  '--shell-surface': 'rgb(255 255 255 / 0.92)',
  '--shell-surface-solid': '#ffffff',
  '--shell-surface-subtle': '#f7f8fa',
  '--shell-control-bg': '#f0f2f4',
  '--shell-control-hover': '#e6e9ef',
  '--shell-control-border': '#e5e7ef',
  '--shell-divider': 'rgb(219 224 237 / 0.8)',
  '--shell-btn-primary-bg': '#282342',
  '--shell-btn-primary-hover': '#383259',
  '--shell-btn-primary-active': '#1d1933',
  '--shell-btn-primary-ink': '#ffffff',
  '--shell-ink-1': '#292544',
  '--shell-ink-brand': '#2e284d',
  '--shell-ink-2': '#5c5f77',
  '--shell-ink-tertiary': '#646a73',
  '--shell-ink-muted': '#767892',
  '--shell-ink-placeholder': '#a9aeb8',
  '--shadow-shell-menu': '0 10px 30px rgb(40 35 66 / 0.14)',
  '--shadow-shell-tab-active': '0 0.125rem 0.4375rem rgb(40 35 66 / 0.1)',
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
  const primarySoft = fixed.token.cssVars?.['--primary-color-1'] || '#ECEEF3'
  const primaryScale2 = fixed.token.cssVars?.['--primary-color-2'] || '#DCE0EA'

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
