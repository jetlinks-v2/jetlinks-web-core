import { computed, onBeforeUnmount, onMounted } from 'vue'
import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import { useSystemStore } from '@jetlinks-web-core/store'

export const PROJECT_SHELL_THEME_ATTR = 'projectShellTheme'
export const PROJECT_SHELL_THEME_VALUE = 'wq1'

// 项目端浅色主题。导航和主操作共用深墨，交互蓝保留给链接、焦点和勾选。
export const PROJECT_WQ1_PALETTE = {
  canvas: '#F5F6F7',
  surface: '#FFFFFF',
  controlBg: '#F2F3F5',
  controlHover: '#E5E6EB',
  controlActive: '#DCE0EA',
  inputBg: '#F2F3F5',
  inputHover: '#E8EBF0',
  navActiveBg: '#282342',
  navActiveInk: '#FFFFFF',
  primary: '#1677FF',
  primaryHover: '#4096FF',
  primaryActive: '#0958D9',
  actionBg: '#282342',
  actionHover: '#383259',
  actionActive: '#1D1933',
  actionInk: '#FFFFFF',
  tintBg: '#E8F3FF',
  tintHover: '#D6ECFF',
  tintBadge: '#BAE0FF',
  tableHeadBg: 'transparent',
  tableHeadInk: '#8F959E',
  textPrimary: '#1F2329',
  textSecondary: '#4E5969',
  textMuted: '#8F959E',
  border: '#E5E6EB',
  divider: '#F2F3F5',
  rowHover: '#FAFBFC',
  rowSelected: '#F7FAFF',
  rowSelectedHover: '#EDF4FF',
  treeSelected: '#EFF0F1',
  success: '#00803A',
  warning: '#B25900',
  error: '#CB2634',
  lavenderBg: 'rgb(152 106 217 / 0.14)',
  lavenderInk: '#7854AE',
} as const

let activeProjectShellCount = 0

export const buildProjectShellAntdTheme = (isDark: boolean): ThemeConfig | undefined => {
  if (isDark) return undefined

  const p = PROJECT_WQ1_PALETTE
  // 状态文字使用深墨色，容器和图标独立指定，避免由文字色推导出偏褐的底色。
  const statusContainers = {
    colorWarningBg: '#FFF7E8',
    colorWarningBorder: '#FFE4BA',
    colorSuccessBg: '#E8FFEA',
    colorSuccessBorder: '#AFF0B5',
    colorErrorBg: '#FFECE8',
    colorErrorBorder: '#FDCDC5',
  }
  const theme = {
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
      ...statusContainers,
      colorWarningBgHover: '#FFEFD4',
      colorWarningBorderHover: '#FFCF8B',
      colorWarningText: p.warning,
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
      Alert: {
        ...statusContainers,
        colorWarning: '#FF7D00',
        colorSuccess: '#00B42A',
        colorError: '#F53F3F',
      },
      Button: {
        borderRadius: 999,
        borderRadiusSM: 999,
        borderRadiusLG: 999,
      },
      Table: {
        headerBg: p.tableHeadBg,
        headerColor: p.tableHeadInk,
        headerSplitColor: 'transparent',
        rowHoverBg: p.rowHover,
        rowSelectedBg: p.rowSelected,
        rowSelectedHoverBg: p.rowSelectedHover,
        borderColor: p.divider,
        footerBg: p.surface,
        // Ant Design Vue 4 的行样式读取通用别名。
        colorFillAlter: p.rowHover,
        controlItemBgActive: p.rowSelected,
        controlItemBgActiveHover: p.rowSelectedHover,
        colorBorderSecondary: p.divider,
      },
      Tree: {
        nodeSelectedBg: p.treeSelected,
        nodeHoverBg: p.canvas,
        directoryNodeSelectedBg: p.treeSelected,
        directoryNodeSelectedColor: p.textPrimary,
        controlItemBgActive: p.treeSelected,
        controlItemBgHover: p.canvas,
      },
      Segmented: {
        itemSelectedBg: p.surface,
        itemSelectedColor: p.textPrimary,
        trackBg: p.controlBg,
        colorBgLayout: p.controlBg,
      },
    },
  }
  return theme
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
