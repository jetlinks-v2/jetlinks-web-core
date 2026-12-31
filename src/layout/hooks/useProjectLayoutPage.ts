import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, type RouteRecordRaw } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import {
  createModuleAppRuntimeHref,
  getProjectCodeFromLocation,
} from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import {
  getSubscribedAppMeta,
  resolveModuleAppDisplayName,
} from '../runtime/subscribedModules'
import type { ProjectShellHeaderState } from '../components/project-shell/ProjectShellHeader.vue'
import type {
  ProjectShellBrand,
  ProjectShellSiderLayout,
  ProjectShellSiderNavigation,
} from '../components/project-shell/ProjectShellSider.vue'
import { useBasicLayoutControllerContext } from './basicLayoutContext'
import {
  useProjectShellNavigation,
  type ProjectTopbarContext,
  type ProjectTopbarTab,
} from './useProjectShellNavigation'
import { useProjectShellTheme } from './useProjectShellTheme'
import { provideShellBack } from './useShellBack'
import { useRouteContentPanel } from './useRouteContentPanel'
import { toHeaderContextTabs } from '../utils/headerContextTabs'

const COLLAPSE_STORAGE_KEY = 'jl.projectShell.siderCollapsed'

export interface UseProjectLayoutPageOptions {
  /** 应用端传入的模块本地 Logo；优先于系统全局 Logo。 */
  appLogo?: () => string | undefined
}

/** 组合项目端与默认应用端的品牌、导航和布局状态，桌面折叠偏好与移动端抽屉互相独立。 */
export function useProjectLayoutPage(options: UseProjectLayoutPageOptions = {}) {
  const route = useRoute()
  const router = useRouter()
  const { t: $t, te } = useI18n()
  const translateExists = typeof te === 'function' ? te : undefined
  const menuStore = useMenuStore()
  const menuError = ref(false)
  // 失败时保留已有菜单，只有首次加载失败才在侧栏展示错误。
  menuStore.$onAction(({ name, onError }) => {
    if (name !== 'queryMenus') return
    menuError.value = false
    onError(() => {
      if (!menuStore.loading) menuError.value = true
    })
  })

  const controller = useBasicLayoutControllerContext('side')
  const layoutVariant = computed(() => controller.layoutVariant?.value ?? 'project')
  const isApplication = computed(() => layoutVariant.value === 'application')
  const routeContentPanel = useRouteContentPanel({ shellEnabled: true })
  const { antdThemeConfig } = useProjectShellTheme()

  const {
    goBack,
    hideHeaderRight,
    layout,
    narrow,
    onClick,
    routeLayoutClassName,
    secondaryTabPosition,
    selectVisibleSecondaryItem,
    settingsActive,
    state,
    systemInfo,
    pageSecondaryMenuActive,
    visibleSecondaryGrouped,
    visibleSecondaryItems,
    visibleSecondarySelectedKey,
  } = controller

  const mainElement = ref<HTMLElement | null>(null)
  const headerScrolled = ref(false)
  // 外层正文、分组正文与 ContentPanel 三者只会有一个负责页面滚动。
  const nestedHost = '.project-layout__content--panel > .project-layout__route-content > .route-content-surface--panel > .route-content-surface__panel, '
    + '.project-layout__content--grouped-page-navigation:not(.project-layout__content--panel) > .project-layout__route-content'

  // 捕获子区域的 scroll 时只检查事件源，避免滚动树或表格时遍历整个页面。
  const onMainScroll = (event: Event) => {
    const target = event.target as HTMLElement | null
    if (target && (target === mainElement.value || target.matches(nestedHost))) {
      headerScrolled.value = target.scrollTop > 0
    }
  }

  watch(() => route.path, () => {
    const main = mainElement.value
    if (main) {
      main.scrollTop = 0
      const nested = main.querySelector<HTMLElement>(nestedHost)
      if (nested) nested.scrollTop = 0
    }
    headerScrolled.value = false
  }, { flush: 'post' })

  const projectMenus = computed(() => menuStore.siderMenus as RouteRecordRaw[])
  const standaloneBusinessAppMenus = computed(() => (
    isApplication.value ? {} : menuStore.standaloneBusinessAppMenus
  ))
  const workbenchLabel = computed(() => $t('projectHeader.nav.workbench'))
  const businessAppSectionLabel = computed(() => $t('projectShell.businessAppSection'))
  const platformSectionLabel = computed(() => $t('projectShell.platformSection'))

  const {
    pinnedTopGroups,
    mainSiderGroups,
    mainSiderSections,
    pinnedBottomGroups,
    hasWorkbenchInMenus,
    isWorkbenchActive,
    activeGroupKey,
    activeAreaKey,
    openGroupKey,
    topbarContext,
    fourthLevelItems,
    fourthLevelSelectedKey,
    navigateWorkbench: navigateBusinessWorkbench,
    navigateGroup,
    navigateArea,
    navigateTab,
    navigateToTarget,
  } = useProjectShellNavigation({
    menus: projectMenus,
    route,
    router,
    workbenchLabel,
    standaloneBusinessAppMenus,
    businessAppSectionLabel,
    platformSectionLabel,
    resolveAppLabel: (appCode) => resolveModuleAppDisplayName(appCode, $t, translateExists),
    resolveAppIcon: (appCode) => getSubscribedAppMeta(appCode)?.meta.icon,
    resolveAppSortIndex: (appCode) => getSubscribedAppMeta(appCode)?.meta.sortIndex,
    createStandaloneHref: (appCode, path) => createModuleAppRuntimeHref(appCode, path, getProjectCodeFromLocation()),
  })

  // 应用端复用项目壳层时一、二级导航已由左侧手风琴承接，不再重复渲染 controller 返回的二级菜单。
  const activeSecondaryItems = computed(() => (
    isApplication.value && !pageSecondaryMenuActive?.value
      ? []
      : (visibleSecondaryItems?.value || [])
  ))

  // 页面级平铺导航（如个人中心）直接提升到项目壳顶栏上下文页签，避免在工作区内再叠一层导航栏。
  const pageTopbarTabs = computed<ProjectTopbarTab[]>(() => {
    const baseContext = topbarContext?.value
    const items = activeSecondaryItems.value
    if (
      state.pure
      || !pageSecondaryMenuActive?.value
      || visibleSecondaryGrouped?.value
      || !items.length
      || baseContext?.mode !== 'title'
      || baseContext?.isDetail
    ) {
      return []
    }
    return toHeaderContextTabs(items, $t)
  })

  const usesPageTopbarTabs = computed(() => pageTopbarTabs.value.length > 0)

  // 同路由切换页面级顶栏页签时同样复位滚动条与顶栏阴影。
  watch(
    () => (usesPageTopbarTabs.value ? visibleSecondarySelectedKey?.value || '' : ''),
    (nextKey, prevKey) => {
      if (!nextKey || nextKey === prevKey) return
      const main = mainElement.value
      if (main) {
        main.scrollTop = 0
        const nested = main.querySelector<HTMLElement>(nestedHost)
        if (nested) nested.scrollTop = 0
      }
      headerScrolled.value = false
    },
    { flush: 'post' },
  )

  const shellBackActive = computed(() => !state.pure && Boolean(topbarContext?.value?.canGoBack))
  const shellBack = provideShellBack(shellBackActive)
  const handleBack = () => shellBack.triggerBack(goBack)
  const headerContext = computed<ProjectTopbarContext>(() => {
    const baseContext = topbarContext?.value
    if (usesPageTopbarTabs.value) {
      const tabs = pageTopbarTabs.value
      const activeKey = visibleSecondarySelectedKey?.value || ''
      const activeTab = tabs.find(tab => tab.key === activeKey)
      return {
        mode: tabs.length > 1 ? 'tabs' : 'title',
        areaLabel: baseContext?.areaLabel || baseContext?.title || '',
        title: activeTab?.label || baseContext?.title || '',
        tabs,
        activeTabKey: activeTab?.key || '',
        isDetail: false,
        detailTitle: '',
        canGoBack: false,
        backLabel: shellBack.label.value,
      }
    }
    return {
      ...baseContext,
      backLabel: shellBack.label.value,
    }
  })

  const brandInfo = computed<ProjectShellBrand>(() => {
    if (isApplication.value) {
      return {
        logo: options.appLogo?.() || layout?.value?.logo || '',
        title: layout?.value?.title?.trim() || '',
      }
    }
    const code = getProjectCodeFromLocation()
    const storage = code ? getProjectStorage(code) : undefined
    const title = storage?.projectName?.trim()
      || storage?.name?.trim()
      || layout?.value?.title
      || workbenchLabel.value
    return {
      logo: layout?.value?.logo || '',
      title,
    }
  })

  const siderNavigation = computed<ProjectShellSiderNavigation>(() => ({
    pinnedTopGroups: pinnedTopGroups.value,
    mainSiderGroups: mainSiderGroups.value,
    mainSiderSections: mainSiderSections.value,
    pinnedBottomGroups: pinnedBottomGroups.value,
    activeGroupKey: activeGroupKey.value,
    activeAreaKey: activeAreaKey.value,
    openGroupKey: openGroupKey.value,
    showWorkbench: !isApplication.value && !menuStore.isProjectAccountHome && !hasWorkbenchInMenus.value && router.hasRoute('project/Workbench'),
    workbenchActive: isWorkbenchActive.value,
    loading: menuStore.loading,
    error: menuError.value,
  }))

  const navigateWorkbench = () => {
    // 应用端与仅个人中心账号的品牌点击都回各自首页，不能把账号送到项目工作台。
    if (isApplication.value || menuStore.isProjectAccountHome) navigateToTarget('/')
    else navigateBusinessWorkbench()
  }

  const siderLayout = computed<ProjectShellSiderLayout>(() => ({
    collapsed: state.collapsed,
    narrow: narrow.value,
  }))

  const headerState = computed<ProjectShellHeaderState>(() => ({
    narrow: narrow.value,
    collapsed: state.collapsed,
    scrolled: headerScrolled.value,
    hideHeaderRight: Boolean(hideHeaderRight),
    showResources: Boolean(systemInfo.value?.front?.resources),
  }))

  const effectiveSecondaryItems = computed(() => {
    if (usesPageTopbarTabs.value) return []
    return activeSecondaryItems.value.length ? activeSecondaryItems.value : (fourthLevelItems?.value || [])
  })

  const effectiveSecondarySelectedKey = computed(() => {
    if (usesPageTopbarTabs.value) return ''
    return activeSecondaryItems.value.length ? visibleSecondarySelectedKey.value : (fourthLevelSelectedKey?.value || '')
  })

  const effectiveSecondaryTabPosition = computed<'top' | 'left'>(() => {
    if (!usesPageTopbarTabs.value && activeSecondaryItems.value.length) return secondaryTabPosition.value
    return 'top'
  })

  const persistDesktopCollapsed = (collapsed: boolean) => {
    if (narrow.value || typeof sessionStorage === 'undefined') return
    try {
      sessionStorage.setItem(COLLAPSE_STORAGE_KEY, collapsed ? '1' : '0')
    } catch {
      // 忽略无痕模式异常
    }
  }

  const toggleCollapsed = () => {
    state.collapsed = !state.collapsed
    persistDesktopCollapsed(state.collapsed)
  }

  const expandSider = () => {
    state.collapsed = false
    persistDesktopCollapsed(false)
  }

  const closeMobileSider = () => {
    if (narrow.value) state.collapsed = true
  }

  const handleTopbarTabSelect = (tab: ProjectTopbarTab) => {
    if (usesPageTopbarTabs.value) {
      if (!tab.disabled) selectVisibleSecondaryItem(tab.key)
      return
    }
    navigateTab(tab)
  }

  const handleSecondarySelect = (key: string) => {
    if (!usesPageTopbarTabs.value && activeSecondaryItems.value.length) {
      selectVisibleSecondaryItem(key)
      return
    }
    navigateToTarget(key)
  }

  onMounted(() => {
    if (narrow.value || typeof sessionStorage === 'undefined') return
    try {
      if (sessionStorage.getItem(COLLAPSE_STORAGE_KEY) === '1') {
        state.collapsed = true
      }
    } catch {
      // 保持默认展开
    }
  })

  watch(narrow, (isNarrow) => {
    if (isNarrow) return
    if (typeof sessionStorage === 'undefined') return
    try {
      state.collapsed = sessionStorage.getItem(COLLAPSE_STORAGE_KEY) === '1'
    } catch {
      state.collapsed = false
    }
  })

  return {
    layoutVariant, mainElement, onMainScroll, routeLayoutClassName, headerScrolled, antdThemeConfig, state, narrow, brandInfo, siderNavigation,
    siderLayout, toggleCollapsed, expandSider, navigateWorkbench, navigateGroup, navigateArea,
    closeMobileSider, topbarContext: headerContext, headerState, navigateTab: handleTopbarTabSelect, goBack: handleBack,
    onClick, settingsActive,
    routeContentPanel, visibleSecondaryGrouped, effectiveSecondaryTabPosition, effectiveSecondaryItems,
    effectiveSecondarySelectedKey, handleSecondarySelect,
  }
}
