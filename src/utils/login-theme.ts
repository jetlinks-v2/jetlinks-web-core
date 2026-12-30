import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import { CORE_SEMANTIC_CSS_VARS_LIGHT, LIGHT_THEME_PALETTE } from './theme-config/palette'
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

const p = LIGHT_THEME_PALETTE

const FIXED_LOGIN_PREVIEW_SHELL_VARS: Record<string, string> = {
  '--shell-canvas': p.surface.canvas,
  '--shell-surface': p.surface.translucent,
  '--shell-surface-solid': p.surface.bg,
  '--shell-surface-subtle': p.surface.bgSubtle,
  '--shell-control-bg': p.surface.bgControl,
  '--shell-control-hover': p.surface.bgControlHover,
  '--shell-control-border': p.border.control,
  '--shell-divider': p.border.divider,
  '--shell-btn-primary-bg': p.primary.base,
  '--shell-btn-primary-hover': p.primary.hover,
  '--shell-btn-primary-active': p.primary.active,
  '--shell-btn-primary-ink': p.primary.ink,
  '--shell-ink-1': p.text.primary,
  '--shell-ink-brand': p.text.primary,
  '--shell-ink-2': p.text.secondary,
  '--shell-ink-tertiary': p.text.tertiary,
  '--shell-ink-muted': p.text.muted,
  '--shell-ink-placeholder': p.text.placeholder,
  '--shadow-shell-menu': p.shadow.menu,
  '--shadow-shell-tab-active': p.shadow.tabActive,
}

/**
 * 为应用内登录外观预览提供与真实登录页一致的默认 CSS 变量，隔绝暗黑等外层主题变量渗透。
 * 由于预览容器位于 :root 后代节点，需同时覆写核心语义变量与直属兼容别名。
 */
export const getFixedLoginPreviewCssVars = (): Record<string, string> => {
  const fixed = getFixedLoginTheme()
  const stateColors = getThemeStylePrimaryStateColors(fixed.style, fixed.color)
  const primary = stateColors.colorPrimary || fixed.color
  const primaryHover = stateColors.colorPrimaryHover || p.primary.hover
  const primaryActive = stateColors.colorPrimaryActive || p.primary.active
  const primarySoft = fixed.token.cssVars?.['--primary-color-soft'] || p.primary.soft
  const primaryScale2 = p.primary.border
  const link = stateColors.colorLink || p.link.base

  return {
    ...(CORE_SEMANTIC_CSS_VARS_LIGHT as Record<string, string>),
    ...FIXED_LOGIN_PREVIEW_SHELL_VARS,
    '--primary-color': primary,
    '--primary-color-1': primarySoft,
    '--primary-color-2': primaryScale2,
    '--primary-color-hover': primaryHover,
    '--primary-color-active': primaryActive,
    '--primary-color-soft': primarySoft,
    '--jet-theme-primary': primary,
    '--jet-theme-primary-1': primarySoft,
    '--jet-theme-primary-2': primaryScale2,
    '--jet-theme-primary-hover': primaryHover,
    '--jet-theme-primary-active': primaryActive,
    '--jet-theme-primary-soft': primarySoft,
    '--ant-primary-color': primary,
    '--ant-color-primary': primary,
    '--ant-color-link': link,
  }
}
