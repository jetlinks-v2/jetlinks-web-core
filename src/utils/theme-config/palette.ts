import type { ThemeStyleCssVars } from '../theme-style/types'

/**
 * JetLinks 前端浅色 / 暗色基础色板唯一事实源。
 * CSS 核心语义层（src/styles/tokens-core.css）、TS 运行时主题（light.ts / dark.ts）、
 * AntD ConfigProvider（antd-theme.ts / useProjectShellTheme.ts）与登录预览隔离（login-theme.ts）
 * 均统一由此处派生，避免多处手写漂移。
 */
export const LIGHT_THEME_PALETTE = {
  surface: {
    canvas: '#F7F7F7',
    bg: '#FFFFFF',
    bgSubtle: '#F9F9F9',
    bgControl: '#F2F2F2',
    bgControlHover: '#E8E8E8',
    bgControlActive: '#DEDEDE',
    bgHover: '#EFEFEF',
    bgSelected: '#EBEBEB',
    rowHover: '#FAFAFA',
    translucent: 'rgb(255 255 255 / 0.96)',
  },
  text: {
    primary: '#0D0D0D',
    secondary: '#5D5D5D',
    tertiary: '#6E6E6E',
    muted: '#8F8F8F',
    placeholder: '#A3A3A3',
    disabled: '#C4C4C4',
  },
  border: {
    hairline: '#ECECEC',
    divider: '#EAEAEA',
    control: '#E2E2E2',
    controlHover: '#CFCFCF',
  },
  primary: {
    base: '#111113',
    hover: '#27272A',
    active: '#09090B',
    ink: '#FFFFFF',
    soft: '#F2F2F2',
    border: '#E5E5E5',
    scale3: '#D4D4D4',
    scale4: '#A3A3A3',
    scale5: '#525252',
  },
  link: {
    base: '#2563EB',
    hover: '#1D4ED8',
    active: '#1E40AF',
    soft: '#EFF6FF',
    softHover: '#DBEAFE',
    border: '#BFDBFE',
  },
  status: {
    success: {
      ink: '#067647',
      bg: '#ECFDF3',
      border: '#A6F4C5',
      icon: '#12B76A',
    },
    warning: {
      ink: '#B54708',
      bg: '#FFF7ED',
      border: '#FEDF89',
      bgHover: '#FFEDD5',
      borderHover: '#FDBA74',
      icon: '#F79009',
    },
    error: {
      ink: '#B91C1C',
      bg: '#FEF2F2',
      border: '#FECACA',
      bgHover: '#FEE2E2',
      icon: '#EF4444',
    },
    info: {
      ink: '#2563EB',
      text: '#1D4ED8',
      bg: '#EFF6FF',
      border: '#BFDBFE',
    },
  },
  accent: {
    aiInk: '#722ED1',
    lavenderBg: 'rgb(152 106 217 / 0.14)',
    lavenderInk: '#7854AE',
  },
  shell: {
    tableHeadBg: 'transparent',
    siderActiveIconBg: 'rgb(0 0 0 / 0.06)',
    siderActiveBadgeBg: 'rgb(0 0 0 / 0.08)',
    inputFocusRing: '0 0 0 0.125rem rgb(17 17 19 / 0.08)',
    focusRing: '0 0 0 0.1875rem rgb(37 99 235 / 0.18)',
  },
  shadow: {
    base: '0 0.375rem 1rem 0 rgba(0, 0, 0, 0.08)',
    secondary: '0 0.125rem 0.5rem rgba(0, 0, 0, 0.05)',
    menu: '0 12px 32px rgb(0 0 0 / 0.10), 0 2px 6px rgb(0 0 0 / 0.04)',
    dialog: '0 12px 32px rgb(0 0 0 / 0.12)',
    tabActive: '0 1px 2px rgb(0 0 0 / 0.08)',
  },
} as const

export const DARK_THEME_PALETTE = {
  surface: {
    canvas: '#0B0F14',
    bg: '#131921',
    bgElevated: '#1C2430',
    bgSubtle: '#19212C',
    bgControl: '#1E2733',
    bgControlHover: '#273343',
    bgControlActive: '#303E51',
    bgHover: '#1D2633',
    bgSelected: '#222D3B',
    rowHover: '#18212C',
    rowSelected: '#122534',
    translucent: 'rgb(19 25 33 / 0.94)',
  },
  text: {
    primary: '#EDF3F8',
    brand: '#F4F8FC',
    secondary: '#9BAAC0',
    tertiary: '#A8B6C8',
    muted: '#7A8CA3',
    placeholder: '#66788E',
    disabled: '#546478',
  },
  border: {
    hairline: '#1F2935',
    divider: 'rgb(75 92 114 / 0.42)',
    control: '#2A3646',
    controlHover: '#3D4E63',
  },
  primary: {
    base: '#38BDF8',
    hover: '#7DD3FC',
    active: '#0EA5E9',
    ink: '#0B0F14',
    soft: '#102838',
    border: '#153449',
    scale3: '#0C4A6E',
    scale4: '#0284C7',
    scale5: '#0EA5E9',
  },
  link: {
    base: '#38BDF8',
    hover: '#7DD3FC',
    active: '#0EA5E9',
    soft: '#102838',
    softHover: '#153449',
    border: '#1D4963',
  },
  status: {
    success: {
      ink: '#6EE7A8',
      bg: '#112F24',
      border: '#1B5E42',
      icon: '#22C55E',
    },
    warning: {
      ink: '#FCD38D',
      bg: '#3D2812',
      border: '#664319',
      bgHover: '#4B3217',
      borderHover: '#7A5220',
      icon: '#F59E0B',
    },
    error: {
      ink: '#FDA4AF',
      bg: '#3A1B24',
      border: '#662835',
      bgHover: '#49222D',
      icon: '#F43F5E',
    },
    info: {
      ink: '#38BDF8',
      text: '#7DD3FC',
      bg: '#102838',
      border: '#1D4963',
    },
  },
  accent: {
    aiInk: '#C4B5FD',
  },
  shell: {
    btnPrimaryBg: '#EDF3F8',
    btnPrimaryHover: '#FFFFFF',
    btnPrimaryActive: '#D8E3EE',
    btnPrimaryInk: '#0B0F14',
    activeBg: '#122938',
    activeInk: '#7DD3FC',
    siderActiveBg: '#122938',
    siderActiveInk: '#7DD3FC',
    siderActiveIconBg: 'rgb(255 255 255 / 0.16)',
    siderActiveBadgeBg: 'rgb(255 255 255 / 0.18)',
    tabIndicator: '#38BDF8',
    inputBg: '#1A222D',
    inputHoverBg: '#222C3A',
    inputFocusBg: '#10161E',
    inputFocusBorder: '#9BAAC0',
    inputFocusRing: '0 0 0 0.125rem rgb(237 243 248 / 0.14)',
    focusRing: '0 0 0 0.1875rem rgb(56 189 248 / 0.25)',
    disabledBg: '#222C38',
    disabledInk: '#A3B2C5',
    tableHeadBg: 'transparent',
  },
  shadow: {
    base: '0 0.5rem 1.5rem rgba(0, 0, 0, 0.48)',
    secondary: '0 0.125rem 0.5rem rgba(0, 0, 0, 0.36)',
  },
} as const

export type LightThemePalette = typeof LIGHT_THEME_PALETTE
export type DarkThemePalette = typeof DARK_THEME_PALETTE
export type BaseThemePalette = LightThemePalette | DarkThemePalette

/**
 * 由基础色板生成唯一推荐的核心语义 CSS 变量表（29 个核心色板变量 + 链接按压态）。
 */
export const createCoreSemanticCssVars = (
  palette: BaseThemePalette,
  primaryOverride?: string,
): ThemeStyleCssVars => {
  const primary = primaryOverride || palette.primary.base
  return {
    // 表面 (6)
    '--canvas': palette.surface.canvas,
    '--bg': palette.surface.bg,
    '--bg-subtle': palette.surface.bgSubtle,
    '--bg-control': palette.surface.bgControl,
    '--bg-hover': palette.surface.bgHover,
    '--bg-selected': palette.surface.bgSelected,
    // 文字 (5)
    '--text-color': palette.text.primary,
    '--text-color-secondary': palette.text.secondary,
    '--text-color-muted': palette.text.muted,
    '--text-color-placeholder': palette.text.placeholder,
    '--text-color-disabled': palette.text.disabled,
    // 边框 (2)
    '--line': palette.border.hairline,
    '--line-strong': palette.border.control,
    // 主锚点 (5)
    '--primary-color': primary,
    '--primary-color-hover': palette.primary.hover,
    '--primary-color-active': palette.primary.active,
    '--primary-color-ink': palette.primary.ink,
    '--primary-color-soft': palette.primary.soft,
    // 交互链接 / 信息色 (4 + active)
    '--color-link': palette.link.base,
    '--color-link-hover': palette.link.hover,
    '--color-link-active': palette.link.active,
    '--color-link-soft': palette.link.soft,
    '--color-link-border': palette.link.border,
    // 状态色 (3 组 × 3；info 直接复用 --color-link*)
    '--success': palette.status.success.ink,
    '--success-bg': palette.status.success.bg,
    '--success-border': palette.status.success.border,
    '--warning': palette.status.warning.ink,
    '--warning-bg': palette.status.warning.bg,
    '--warning-border': palette.status.warning.border,
    '--error': palette.status.error.ink,
    '--error-bg': palette.status.error.bg,
    '--error-border': palette.status.error.border,
    '--info': palette.status.info.ink,
    '--info-bg': palette.status.info.bg,
    '--info-border': palette.status.info.border,
  }
}

export const CORE_SEMANTIC_CSS_VARS_LIGHT = createCoreSemanticCssVars(LIGHT_THEME_PALETTE)
export const CORE_SEMANTIC_CSS_VARS_DARK = createCoreSemanticCssVars(DARK_THEME_PALETTE)
