import type { AliasToken } from 'ant-design-vue/es/theme/interface'

export const REQUIRED_ANTD_TOKEN_KEYS = [
  'colorPrimary',
  'colorInfo',
  'colorSuccess',
  'colorWarning',
  'colorError',
  'colorBgBase',
  'colorBgLayout',
  'colorBgContainer',
  'colorBgElevated',
  'colorTextBase',
  'colorText',
  'colorTextSecondary',
  'colorBorder',
  'colorBorderSecondary',
  'borderRadius',
  'borderRadiusLG',
  'borderRadiusSM',
  'boxShadow',
  'boxShadowSecondary'
] as const satisfies readonly (keyof AliasToken)[]

export const OPTIONAL_ANTD_TOKEN_KEYS = [
  'fontFamily',
  'colorPrimaryBgHover',
  'colorPrimaryBorderHover',
  'colorPrimaryHover',
  'colorPrimaryActive',
  'colorPrimaryTextHover',
  'colorPrimaryText',
  'colorPrimaryTextActive',
  'colorLink',
  'colorLinkHover',
  'colorLinkActive',
  'wireframe'
] as const satisfies readonly (keyof AliasToken)[]

export const ANTD_TOKEN_KEYS = [
  ...REQUIRED_ANTD_TOKEN_KEYS,
  ...OPTIONAL_ANTD_TOKEN_KEYS
] as const satisfies readonly (keyof AliasToken)[]

export type RequiredThemeAntdToken = Pick<AliasToken, typeof REQUIRED_ANTD_TOKEN_KEYS[number]>
export type OptionalThemeAntdToken = Partial<Pick<AliasToken, typeof OPTIONAL_ANTD_TOKEN_KEYS[number]>>

export type ThemeStyleCssVarName =
  | `--jet-theme-${string}`
  | `--layout-${string}`
  | `--chrome-${string}`
  | `--app-${string}`
  | `--brand-${string}`
  | `--accent-${string}`
  | `--macaron-${string}`
  | `--gap-${string}`
  | `--padding-${string}`
  | `--ind-${string}`
  | `--cp-${string}`
  | `--cap-${string}`
  | `--ambient-${string}`
  | `--code-${string}`
  | `--fs-${string}`
  | `--space-${string}`
  | `--shadow-${string}`
  | `--ring-${string}`
  | `--z-${string}`
  | `--font-${string}`
  | `--lh-${string}`
  | `--r-${string}`
  | '--primary-color'
  | '--primary-color-1'
  | '--primary-color-2'
  | '--primary-color-active'
  | '--text-color'
  | '--text-color-secondary'
  | '--text-color-disabled'
  | '--canvas'
  | '--bg'
  | '--bg-elev'
  | '--bg-sunken'
  | '--bg-hover'
  | '--bg-2'
  | '--line'
  | '--line-2'
  | '--line-strong'
  | '--ink-1'
  | '--ink-2'
  | '--ink-3'
  | '--ink-4'
  | '--ink-5'
  | '--accent'
  | '--accent-ink'
  | '--accent-soft'
  | '--danger'
  | '--danger-bg'
  | '--warning'
  | '--warning-bg'
  | '--success'
  | '--success-bg'
  | '--ok'
  | '--ok-bg'
  | '--ok-line'
  | '--warn'
  | '--warn-bg'
  | '--warn-line'
  | '--err'
  | '--err-bg'
  | '--err-line'
  | '--info'
  | '--info-bg'
  | '--info-line'
  | '--topbar-h'
  | '--sidebar-w'
  | '--row-h'
  | '--pad-y'
  | '--jet-z-index-custom-drawer'

export type ThemeStyleCssVars = Partial<Record<ThemeStyleCssVarName, string>>

export interface ThemeStyleToken extends RequiredThemeAntdToken, OptionalThemeAntdToken {
  label: string
  layout?: ThemeLayoutToken
  cssVars?: ThemeStyleCssVars
}

export interface ThemeLayoutToken {
  menuVariant?: 'classic' | 'compact-search'
  showMenuSearch?: boolean
  siderWidth?: number
}
