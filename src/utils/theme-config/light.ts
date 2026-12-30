import theme from '@theme-config'
import type { ThemeStyleToken } from '../theme-style/types'
import { buildSharedAntdLightToken } from './antd-theme'
import { createCoreSemanticCssVars, LIGHT_THEME_PALETTE } from './palette'
import { sharedLayout } from './shared-layout'

export const createLightThemeToken = (lightPrimaryColor: string): ThemeStyleToken => {
  const p = LIGHT_THEME_PALETTE
  const antdLightToken = buildSharedAntdLightToken(lightPrimaryColor)

  return {
    label: '白色',
    colorPrimary: lightPrimaryColor,
    colorInfo: p.status.info.ink,
    colorSuccess: p.status.success.ink,
    colorWarning: p.status.warning.ink,
    colorError: p.status.error.ink,
    colorBgBase: p.surface.bg,
    colorBgLayout: p.surface.canvas,
    colorBgContainer: p.surface.bg,
    colorBgElevated: p.surface.bg,
    colorTextBase: p.text.primary,
    colorText: p.text.primary,
    colorTextSecondary: p.text.secondary,
    colorBorder: p.border.control,
    colorBorderSecondary: p.border.hairline,
    ...antdLightToken,
    borderRadius: Number(theme.borderRadius) || 6,
    borderRadiusLG: 8,
    borderRadiusSM: 4,
    boxShadow: p.shadow.base,
    boxShadowSecondary: p.shadow.secondary,
    fontFamily: 'AliRegular, sans-serif',
    layout: sharedLayout,
    cssVars: createCoreSemanticCssVars(p, lightPrimaryColor),
  }
}
