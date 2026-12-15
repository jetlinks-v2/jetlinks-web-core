import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import { useSystemStore } from '@jetlinks-web-core/store'

export const PROJECT_SHELL_THEME_ATTR = 'projectShellTheme'
export const PROJECT_SHELL_THEME_VALUE = 'wq1'

/**
 * 项目端 WQ1 莫兰迪柔雾色系：
 * - 画布采用极浅薰衣草柔雾白 (#F6F5FA)，卡片与侧栏纯白无硬边框
 * - 深梅紫墨 (#282342) 仅作为顶栏与侧栏的导航激活锚点
 * - 业务主操作按钮采用柔和浅天蓝 (#EAF2FD / #3F6DA4)，AntD 交互主色采用清透蓝 (#3B82F6)
 * - 顶栏右侧快捷图标按钮保持纯净白底 (#FFFFFF)
 * 仅在 ProjectLayoutPage 浅色模式下生效，不影响租户中台、独立应用壳与暗色模式。
 */
export const PROJECT_WQ1_PALETTE = {
  canvas: '#F6F5FA',
  surface: '#FFFFFF',
  controlBg: '#EEF0F2',
  controlHover: '#E4E7EB',
  controlActive: '#DADFE5',
  inputBg: '#F0F2F4',
  inputHover: '#E8EBEF',
  navActiveBg: '#282342',
  navActiveInk: '#FFFFFF',
  primary: '#1677FF',
  primaryHover: '#4096FF',
  primaryActive: '#0958D9',
  actionBg: '#E6F4FF',
  actionHover: '#D6ECFF',
  actionActive: '#BAE0FF',
  actionInk: '#1677FF',
  tintBg: '#E6F4FF',
  tintHover: '#D6ECFF',
  tintBadge: '#BAE0FF',
  tableHeadBg: '#EEF0F2',
  tableHeadInk: '#292544',
  textPrimary: '#292544',
  textSecondary: '#72768E',
  textMuted: '#9A9CAF',
  border: '#E8E7F0',
  divider: '#F0EFF5',
  rowHover: '#FAF9FD',
  success: '#579C80',
  warning: '#D48806',
  error: '#CF1322',
  lavenderBg: 'rgb(152 106 217 / 0.14)',
  lavenderInk: '#7854AE',
} as const

let activeProjectShellCount = 0

export const buildProjectShellAntdTheme = (isDark: boolean): ThemeConfig | undefined => {
  if (isDark) return undefined

  const p = PROJECT_WQ1_PALETTE
  return {
    token: {
      colorPrimary: p.primary,
      colorPrimaryHover: p.primaryHover,
      colorPrimaryActive: p.primaryActive,
      colorPrimaryBg: p.tintBg,
      colorPrimaryBgHover: p.tintHover,
      colorPrimaryBorder: '#91CAFF',
      colorPrimaryBorderHover: '#69B1FF',
      colorPrimaryText: p.primary,
      colorPrimaryTextHover: p.primaryHover,
      colorPrimaryTextActive: p.primaryActive,
      colorInfo: p.primary,
      colorInfoBg: p.tintBg,
      colorLink: p.primary,
      colorLinkHover: p.primaryHover,
      colorLinkActive: p.primaryActive,
      colorSuccess: p.success,
      colorWarning: p.warning,
      colorError: p.error,
      colorTextBase: p.textPrimary,
      colorText: p.textPrimary,
      colorTextSecondary: p.textSecondary,
      colorTextTertiary: p.textMuted,
      colorBgBase: p.surface,
      colorBgLayout: p.canvas,
      colorBgContainer: p.surface,
      colorBgElevated: p.surface,
      colorBorder: p.border,
      colorBorderSecondary: p.divider,
      controlItemBgActive: p.tintBg,
      controlItemBgActiveHover: p.tintHover,
      controlItemBgHover: p.rowHover,
    },
    components: {
      Table: {
        headerBg: p.tableHeadBg,
        headerColor: p.tableHeadInk,
        headerSplitColor: 'transparent',
        rowHoverBg: p.rowHover,
        rowSelectedBg: p.tintBg,
        rowSelectedHoverBg: p.tintHover,
        borderColor: p.divider,
        footerBg: p.surface,
      },
      Tree: {
        nodeSelectedBg: p.tintBg,
        nodeHoverBg: p.rowHover,
        directoryNodeSelectedBg: p.tintBg,
        directoryNodeSelectedColor: p.actionInk,
      },
      Segmented: {
        itemSelectedBg: p.surface,
        itemSelectedColor: p.textPrimary,
        trackBg: p.inputBg,
      },
    },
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
    syncRootThemeAttr(!isDark.value)
  })

  watch(isDark, (dark) => {
    if (!mounted) return
    syncRootThemeAttr(!dark)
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
