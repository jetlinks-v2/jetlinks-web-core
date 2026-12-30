import { computed, onBeforeUnmount, onMounted } from 'vue'
import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import { useSystemStore } from '@jetlinks-web-core/store'

export const PROJECT_SHELL_THEME_ATTR = 'projectShellTheme'
export const PROJECT_SHELL_THEME_VALUE = 'wq1'

// 项目端浅色主题（ChatGPT 纯中性极简系）：纯中性灰底 + 轻灰侧栏选中 + 炭黑主操作 + 纯净钴蓝交互反馈。
export const PROJECT_WQ1_PALETTE = {
  canvas: '#F7F7F7',
  surface: '#FFFFFF',
  controlBg: '#F2F2F2',
  controlHover: '#E8E8E8',
  controlActive: '#DEDEDE',
  inputBg: '#F2F2F2',
  inputHover: '#E8E8E8',
  navActiveBg: '#EBEBEB',
  navActiveInk: '#0D0D0D',
  primary: '#2563EB',
  primaryHover: '#1D4ED8',
  primaryActive: '#1E40AF',
  actionBg: '#111113',
  actionHover: '#27272A',
  actionActive: '#09090B',
  actionInk: '#FFFFFF',
  tintBg: '#EFF6FF',
  tintHover: '#DBEAFE',
  tintBadge: '#BFDBFE',
  tableHeadBg: 'transparent',
  tableHeadInk: '#8F8F8F',
  textPrimary: '#0D0D0D',
  textSecondary: '#5D5D5D',
  textMuted: '#8F8F8F',
  border: '#E2E2E2',
  divider: '#ECECEC',
  rowHover: '#FAFAFA',
  rowSelected: '#EFF6FF',
  rowSelectedHover: '#DBEAFE',
  treeSelected: '#EBEBEB',
  success: '#067647',
  warning: '#B54708',
  error: '#B91C1C',
  lavenderBg: 'rgb(152 106 217 / 0.14)',
  lavenderInk: '#7854AE',
} as const

let activeProjectShellCount = 0

export const buildProjectShellAntdTheme = (isDark: boolean): ThemeConfig | undefined => {
  if (isDark) return undefined

  const p = PROJECT_WQ1_PALETTE
  // 状态文字使用高对比深色，容器和图标独立指定，避免由文字色推导出偏褐的底色。
  const statusContainers = {
    colorWarningBg: '#FFF7ED',
    colorWarningBorder: '#FEDF89',
    colorSuccessBg: '#ECFDF3',
    colorSuccessBorder: '#A6F4C5',
    colorErrorBg: '#FEF2F2',
    colorErrorBorder: '#FECACA',
  }
  const theme = {
    token: {
      colorPrimary: p.primary,
      colorPrimaryHover: p.primaryHover,
      colorPrimaryActive: p.primaryActive,
      colorPrimaryBg: p.tintBg,
      colorPrimaryBgHover: p.tintHover,
      colorPrimaryBorder: '#BFDBFE',
      colorPrimaryBorderHover: '#93C5FD',
      colorPrimaryText: p.primary,
      colorPrimaryTextHover: p.primaryHover,
      colorPrimaryTextActive: p.primaryActive,
      colorInfo: '#2563EB',
      colorInfoBg: p.tintBg,
      colorLink: p.primary,
      colorLinkHover: p.primaryHover,
      colorLinkActive: p.primaryActive,
      colorSuccess: p.success,
      colorWarning: p.warning,
      ...statusContainers,
      colorWarningBgHover: '#FFEDD5',
      colorWarningBorderHover: '#FDBA74',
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
        colorWarning: '#F79009',
        colorSuccess: '#12B76A',
        colorError: '#EF4444',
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
      Radio: {
        buttonSolidCheckedBg: p.actionBg,
        buttonSolidCheckedHoverBg: p.actionHover,
        buttonSolidCheckedActiveBg: p.actionActive,
        buttonSolidCheckedColor: p.actionInk,
        buttonColor: p.textSecondary,
        buttonCheckedBg: p.surface,
      },
      Tabs: {
        inkBarColor: p.textPrimary,
        itemColor: p.textSecondary,
        itemHoverColor: p.textPrimary,
        itemSelectedColor: p.textPrimary,
        itemActiveColor: p.textPrimary,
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
