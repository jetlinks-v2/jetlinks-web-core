import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, type RouteRecordRaw } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import type { ProjectShellHeaderState } from '../components/project-shell/ProjectShellHeader.vue'
import type {
  ProjectShellBrand,
  ProjectShellSiderLayout,
  ProjectShellSiderNavigation,
} from '../components/project-shell/ProjectShellSider.vue'
import { useBasicLayoutControllerContext } from './basicLayoutContext'
import { useProjectShellNavigation } from './useProjectShellNavigation'
import { useProjectShellTheme } from './useProjectShellTheme'
import { provideShellBack } from './useShellBack'
import { useRouteContentPanel } from './useRouteContentPanel'

const COLLAPSE_STORAGE_KEY = 'jl.projectShell.siderCollapsed'

/** 组合项目端的品牌、导航和布局状态，桌面折叠偏好与移动端抽屉互相独立。 */
export function useProjectLayoutPage() {
  const route = useRoute()
  const router = useRouter()
  const { t: $t } = useI18n()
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
  const routeContentPanel = useRouteContentPanel()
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
  const workbenchLabel = computed(() => $t('projectHeader.nav.workbench'))

  const {
    pinnedTopGroups,
    mainSiderGroups,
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
  })

  const shellBackActive = computed(() => !state.pure && topbarContext.value.canGoBack)
  const shellBack = provideShellBack(shellBackActive)
  const handleBack = () => shellBack.triggerBack(goBack)
  const headerContext = computed(() => ({
    ...topbarContext.value,
    backLabel: shellBack.label.value,
  }))

  const brandInfo = computed<ProjectShellBrand>(() => {
    const code = getProjectCodeFromLocation()
    const storage = code ? getProjectStorage(code) : undefined
    const title = storage?.projectName?.trim()
      || storage?.name?.trim()
      || layout.value.title
      || workbenchLabel.value
    return {
      logo: layout.value.logo || '',
      title,
    }
  })

  const siderNavigation = computed<ProjectShellSiderNavigation>(() => ({
    pinnedTopGroups: pinnedTopGroups.value,
    mainSiderGroups: mainSiderGroups.value,
    pinnedBottomGroups: pinnedBottomGroups.value,
    activeGroupKey: activeGroupKey.value,
    activeAreaKey: activeAreaKey.value,
    openGroupKey: openGroupKey.value,
    showWorkbench: !menuStore.isProjectAccountHome && !hasWorkbenchInMenus.value && router.hasRoute('project/Workbench'),
    workbenchActive: isWorkbenchActive.value,
    loading: menuStore.loading,
    error: menuError.value,
  }))

  const navigateWorkbench = () => {
    // 品牌按钮也走项目首页回退，不能把仅能访问个人中心的账号送到工作台。
    if (menuStore.isProjectAccountHome) navigateToTarget('/')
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

  const effectiveSecondaryItems = computed(() => (
    visibleSecondaryItems.value.length ? visibleSecondaryItems.value : fourthLevelItems.value
  ))

  const effectiveSecondarySelectedKey = computed(() => (
    visibleSecondaryItems.value.length ? visibleSecondarySelectedKey.value : fourthLevelSelectedKey.value
  ))

  const effectiveSecondaryTabPosition = computed<'top' | 'left'>(() => {
    if (visibleSecondaryItems.value.length) return secondaryTabPosition.value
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

  const handleSecondarySelect = (key: string) => {
    if (visibleSecondaryItems.value.length) {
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
    mainElement, onMainScroll, routeLayoutClassName, headerScrolled, antdThemeConfig, state, narrow, brandInfo, siderNavigation,
    siderLayout, toggleCollapsed, expandSider, navigateWorkbench, navigateGroup, navigateArea,
    closeMobileSider, topbarContext: headerContext, headerState, navigateTab, goBack: handleBack,
    onClick, settingsActive,
    routeContentPanel, visibleSecondaryGrouped, effectiveSecondaryTabPosition, effectiveSecondaryItems,
    effectiveSecondarySelectedKey, handleSecondarySelect,
  }
}
