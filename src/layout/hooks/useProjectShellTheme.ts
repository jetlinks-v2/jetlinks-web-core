import { computed, onBeforeUnmount, onMounted } from 'vue'
import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import { useSystemStore } from '@jetlinks-web-core/store'

export const PROJECT_SHELL_THEME_ATTR = 'projectShellTheme'
export const PROJECT_SHELL_THEME_VALUE = 'wq1'

// 项目端浅色主题：导航与主操作使用冷炭黑，光学天青保留给链接、悬停、焦点与勾选反馈。
export const PROJECT_WQ1_PALETTE = {
  canvas: '#F3F6F9',
  surface: '#FFFFFF',
  controlBg: '#EFF3F7',
  controlHover: '#E3E9F0',
  controlActive: '#D5DEE8',
  inputBg: '#EFF3F7',
  inputHover: '#E5EBF2',
  navActiveBg: '#161C24',
  navActiveInk: '#FFFFFF',
  primary: '#0274B3',
  primaryHover: '#035F94',
  primaryActive: '#074B73',
  actionBg: '#161C24',
  actionHover: '#242E3B',
  actionActive: '#0E1319',
  actionInk: '#FFFFFF',
  tintBg: '#EDF8FE',
  tintHover: '#DCF2FD',
  tintBadge: '#B8E5FC',
  tableHeadBg: 'transparent',
  tableHeadInk: '#7C8B9E',
  textPrimary: '#161C24',
  textSecondary: '#4A5568',
  textMuted: '#7C8B9E',
  border: '#DDE4EC',
  divider: '#EEF2F6',
  rowHover: '#F7FAFD',
  rowSelected: '#F2FAFF',
  rowSelectedHover: '#E6F5FE',
  treeSelected: '#E6ECF2',
  success: '#007A37',
  warning: '#B25900',
  error: '#C62533',
  lavenderBg: 'rgb(152 106 217 / 0.14)',
  lavenderInk: '#7854AE',
} as const

let activeProjectShellCount = 0

export const buildProjectShellAntdTheme = (isDark: boolean): ThemeConfig | undefined => {
  if (isDark) return undefined

  const p = PROJECT_WQ1_PALETTE
  // 状态文字使用高对比深色，容器和图标独立指定，避免由文字色推导出偏褐的底色。
  const statusContainers = {
    colorWarningBg: '#FFF7E8',
    colorWarningBorder: '#FFE4BA',
    colorSuccessBg: '#E7FBF0',
    colorSuccessBorder: '#AFF0B5',
    colorErrorBg: '#FFECEE',
    colorErrorBorder: '#FDCDC5',
  }
  const theme = {
    token: {
      colorPrimary: p.primary,
      colorPrimaryHover: p.primaryHover,
      colorPrimaryActive: p.primaryActive,
      colorPrimaryBg: p.tintBg,
      colorPrimaryBgHover: p.tintHover,
      colorPrimaryBorder: '#B8E5FC',
      colorPrimaryBorderHover: '#7DD3FC',
      colorPrimaryText: p.primary,
      colorPrimaryTextHover: p.primaryHover,
      colorPrimaryTextActive: p.primaryActive,
      colorInfo: '#0284C7',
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
