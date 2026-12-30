import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import type { AliasToken } from 'ant-design-vue/es/theme/interface'
import { LIGHT_THEME_PALETTE } from './palette'

export interface SharedAntdComponentsOptions {
  isDark: boolean
  controlHeight?: number
  pillButtons?: boolean
}

/**
 * 构建浅色主题全站共享的 AntD AliasToken，由 LIGHT_THEME_PALETTE 单一真源派生。
 * 主锚点统一为炭黑 #111113，链接与信息态统一为纯净钴蓝 #2563EB，菜单/树/下拉选中为轻灰 #EBEBEB。
 */
export const buildSharedAntdLightToken = (primaryColor?: string): Partial<AliasToken> => {
  const p = LIGHT_THEME_PALETTE
  const primary = primaryColor || p.primary.base

  return {
    colorPrimary: primary,
    colorPrimaryHover: p.primary.hover,
    colorPrimaryActive: p.primary.active,
    colorPrimaryBg: p.primary.soft,
    colorPrimaryBgHover: p.surface.bgControlHover,
    colorPrimaryBorder: p.primary.border,
    colorPrimaryBorderHover: p.primary.hover,
    colorPrimaryText: primary,
    colorPrimaryTextHover: p.primary.hover,
    colorPrimaryTextActive: p.primary.active,
    colorInfo: p.status.info.ink,
    colorInfoBg: p.status.info.bg,
    colorInfoBorder: p.status.info.border,
    colorLink: p.link.base,
    colorLinkHover: p.link.hover,
    colorLinkActive: p.link.active,
    colorSuccess: p.status.success.ink,
    colorSuccessBg: p.status.success.bg,
    colorSuccessBorder: p.status.success.border,
    colorWarning: p.status.warning.ink,
    colorWarningBg: p.status.warning.bg,
    colorWarningBgHover: p.status.warning.bgHover,
    colorWarningBorder: p.status.warning.border,
    colorWarningBorderHover: p.status.warning.borderHover,
    colorWarningText: p.status.warning.ink,
    colorError: p.status.error.ink,
    colorErrorBg: p.status.error.bg,
    colorErrorBorder: p.status.error.border,
    colorTextBase: p.text.primary,
    colorText: p.text.primary,
    colorTextSecondary: p.text.secondary,
    colorTextTertiary: p.text.muted,
    colorTextQuaternary: p.text.placeholder,
    colorTextDisabled: p.text.disabled,
    colorBgBase: p.surface.bg,
    colorBgLayout: p.surface.canvas,
    colorBgContainer: p.surface.bg,
    colorBgElevated: p.surface.bg,
    colorBorder: p.border.control,
    colorBorderSecondary: p.border.hairline,
    controlItemBgHover: p.surface.bgHover,
    controlItemBgActive: p.surface.bgSelected,
    controlItemBgActiveHover: p.border.control,
  }
}

/**
 * 构建基于 ant-design-vue@4.2.6 真实生效字段的组件级 ThemeConfig.components。
 * 保证主按钮 / Tabs / Radio / Segmented / Switch / Menu / Pagination 纯中性炭黑，
 * 同时 Checkbox / Tree 复选框与 Table 勾选行使用纯净钴蓝反馈并满足 WCAG AA。
 */
export const buildSharedAntdComponents = ({
  isDark,
  controlHeight,
  pillButtons = false,
}: SharedAntdComponentsOptions): ThemeConfig['components'] => {
  const paginationControlHeight = controlHeight !== undefined ? { controlHeightSM: controlHeight } : {}

  if (isDark) {
    return controlHeight !== undefined ? { Pagination: paginationControlHeight } : undefined
  }

  const p = LIGHT_THEME_PALETTE
  const statusContainers = {
    colorSuccessBg: p.status.success.bg,
    colorSuccessBorder: p.status.success.border,
    colorWarningBg: p.status.warning.bg,
    colorWarningBorder: p.status.warning.border,
    colorErrorBg: p.status.error.bg,
    colorErrorBorder: p.status.error.border,
    colorInfoBg: p.status.info.bg,
    colorInfoBorder: p.status.info.border,
  }

  return {
    Alert: {
      ...statusContainers,
      colorSuccess: p.status.success.icon,
      colorWarning: p.status.warning.icon,
      colorError: p.status.error.icon,
      colorInfo: p.status.info.ink,
    },
    Button: {
      colorPrimary: p.primary.base,
      colorPrimaryHover: p.primary.hover,
      colorPrimaryActive: p.primary.active,
      colorLink: p.link.base,
      colorLinkHover: p.link.hover,
      colorLinkActive: p.link.active,
      ...(pillButtons ? { borderRadius: 999, borderRadiusSM: 999, borderRadiusLG: 999 } : {}),
    },
    Tabs: {
      colorPrimary: p.text.primary,
      colorPrimaryHover: p.primary.hover,
      colorPrimaryActive: p.primary.active,
      colorTextHeading: p.text.primary,
      colorTextDescription: p.text.secondary,
    },
    Radio: {
      colorPrimary: p.primary.base,
      colorPrimaryHover: p.primary.hover,
      colorPrimaryActive: p.primary.active,
      colorTextLightSolid: p.primary.ink,
      colorBgContainer: p.surface.bg,
    },
    Segmented: {
      colorBgLayout: p.surface.bgControl,
      colorBgElevated: p.surface.bg,
      colorTextLabel: p.text.secondary,
      colorText: p.text.primary,
    },
    Checkbox: {
      colorPrimary: p.link.base,
      colorPrimaryHover: p.link.hover,
    },
    Switch: {
      colorPrimary: p.primary.base,
      colorPrimaryHover: p.primary.hover,
    },
    Table: {
      colorBgContainer: p.surface.bg,
      colorFillAlter: p.surface.rowHover,
      controlItemBgActive: p.link.soft,
      controlItemBgActiveHover: p.link.softHover,
      colorBorderSecondary: p.border.hairline,
      colorTextHeading: p.text.muted,
    },
    Tree: {
      controlItemBgActive: p.surface.bgSelected,
      controlItemBgHover: p.surface.canvas,
      colorPrimary: p.link.base,
      colorPrimaryHover: p.link.hover,
    },
    Menu: {
      colorItemText: p.text.primary,
      colorItemTextHover: p.text.primary,
      colorItemTextSelected: p.text.primary,
      colorItemTextHoverHorizontal: p.text.primary,
      colorItemTextSelectedHorizontal: p.text.primary,
      colorItemTextDisabled: p.text.disabled,
      colorItemBgSelected: p.surface.bgSelected,
      colorItemBgHover: p.surface.bgHover,
    },
    Pagination: {
      colorPrimary: p.primary.base,
      colorPrimaryHover: p.primary.hover,
      ...paginationControlHeight,
    },
  }
}
