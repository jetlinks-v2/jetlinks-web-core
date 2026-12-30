import { computed, onBeforeUnmount, onMounted } from 'vue'
import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import { useSystemStore } from '@jetlinks-web-core/store'
import { LIGHT_THEME_PALETTE } from '@jetlinks-web-core/utils/theme-config/palette'
import {
  buildSharedAntdComponents,
  buildSharedAntdLightToken,
} from '@jetlinks-web-core/utils/theme-config/antd-theme'

export const PROJECT_SHELL_THEME_ATTR = 'projectShellTheme'
export const PROJECT_SHELL_THEME_VALUE = 'wq1'

const p = LIGHT_THEME_PALETTE

// 项目端浅色色板视图：完全由 LIGHT_THEME_PALETTE 单一真源派生；主锚点统一为炭黑，链接与信息态为钴蓝。
export const PROJECT_WQ1_PALETTE = {
  canvas: p.surface.canvas,
  surface: p.surface.bg,
  controlBg: p.surface.bgControl,
  controlHover: p.surface.bgControlHover,
  controlActive: p.surface.bgControlActive,
  inputBg: p.surface.bgControl,
  inputHover: p.surface.bgControlHover,
  navActiveBg: p.surface.bgSelected,
  navActiveInk: p.text.primary,
  primary: p.primary.base,
  primaryHover: p.primary.hover,
  primaryActive: p.primary.active,
  link: p.link.base,
  linkHover: p.link.hover,
  linkActive: p.link.active,
  actionBg: p.primary.base,
  actionHover: p.primary.hover,
  actionActive: p.primary.active,
  actionInk: p.primary.ink,
  tintBg: p.link.soft,
  tintHover: p.link.softHover,
  tintBadge: p.link.border,
  tableHeadBg: p.shell.tableHeadBg,
  tableHeadInk: p.text.muted,
  textPrimary: p.text.primary,
  textSecondary: p.text.secondary,
  textMuted: p.text.muted,
  border: p.border.control,
  divider: p.border.hairline,
  rowHover: p.surface.rowHover,
  rowSelected: p.link.soft,
  rowSelectedHover: p.link.softHover,
  treeSelected: p.surface.bgSelected,
  success: p.status.success.ink,
  warning: p.status.warning.ink,
  error: p.status.error.ink,
  lavenderBg: p.accent.lavenderBg,
  lavenderInk: p.accent.lavenderInk,
} as const

let activeProjectShellCount = 0

export const buildProjectShellAntdTheme = (isDark: boolean): ThemeConfig | undefined => {
  if (isDark) return undefined

  return {
    token: buildSharedAntdLightToken(),
    components: buildSharedAntdComponents({ isDark: false, pillButtons: true }),
  }
}

const syncRootThemeAttr = (active: boolean) => {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (active) {
    root.dataset[PROJECT_SHELL_THEME_ATTR] = PROJECT_SHELL_THEME_VALUE
  } else {
    delete root.dataset[PROJECT_SHELL_THEME_ATTR]
  }
}

export const useProjectShellTheme = () => {
  const systemStore = useSystemStore()
  const isDark = computed(() => systemStore.themeStyle === 'dark')
  const antdThemeConfig = computed(() => buildProjectShellAntdTheme(isDark.value))

  let mounted = false

  onMounted(() => {
    mounted = true
    activeProjectShellCount += 1
    // 传送到 body 的浮层在两种模式下都需要识别项目壳。
    syncRootThemeAttr(true)
  })

  onBeforeUnmount(() => {
    if (!mounted) return
    mounted = false
    activeProjectShellCount = Math.max(0, activeProjectShellCount - 1)
    if (activeProjectShellCount === 0) {
      syncRootThemeAttr(false)
    }
  })

  return {
    isDark,
    antdThemeConfig,
  }
}
