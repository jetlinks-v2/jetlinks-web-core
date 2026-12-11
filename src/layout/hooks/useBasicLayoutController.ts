import { computed, h, reactive, ref, watch, watchEffect, type ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMediaQuery, useWindowScroll } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { useResponsiveLayoutDimensions } from '@jetlinks-web-core/hooks'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useMenuAppStore } from '@jetlinks-web-core/store/menuApp'
import { useSystemStore, type LayoutMode } from '@jetlinks-web-core/store/system'
import { isWorkspaceHomePath } from '@jetlinks-web-core/utils/menuApp'
import HeaderWorkspaceNav from '../components/HeaderWorkspaceNav.vue'
import { getHideHeaderRightConfig, routerFallback } from '@jetlinks-web-core/utils'
import { isBusinessApplicationRuntime } from '@jetlinks-web-core/utils/business-application-runtime'
import { isSubApp } from '@jetlinks-web-core/utils/consts'
import { useGlobalHomeAgent } from '@jetlinks-web-core/layout/components/AiChat/useGlobalHomeAgent'
import {
  PROJECT_SETTINGS_MENU_CODE,
  PROJECT_SETTINGS_ROUTE_NAME,
} from '../navigation.constants'
import type { BasicLayoutVariant } from '../runtime/layoutVariant'
import { filterMenusByKeyword } from '../utils/menuSearch'
import { renderPrimaryMenuGroup } from '../utils/projectMenuRender'
import { getProjectSidebarOpenKeys } from '../utils/projectSidebarOpenKeys'
import { getMenuKey, useProjectNavigation } from './useProjectNavigation'
import { provideProjectSecondaryMenu } from './useProjectSecondaryMenu'
import { useProjectSecondaryMenuExtensions } from './useProjectSecondaryMenuExtensions'

type ProjectBreadcrumbRoute = {
  path?: string
}

type PrimaryMenuClickEvent = {
  key: string | number
  item?: {
    path?: string
    key?: string | number
  }
}

type LayoutMicroAppData = {
  layoutType?: unknown
}

type LayoutMicroApp = {
  addDataListener?: (
    listener: (data: LayoutMicroAppData) => void,
    autoTrigger?: boolean,
  ) => void
  getGlobalData?: () => {
    api?: {
      routerFallback?: () => void
    }
  }
}

const getLayoutMicroApp = () => (
  (window as Window & { microApp?: LayoutMicroApp }).microApp
)

export const useBasicLayoutController = (
  layoutVariant: ComputedRef<BasicLayoutVariant>,
) => {
  const router = useRouter()
  const route = useRoute()
  const systemStore = useSystemStore()
  const menuStore = useMenuStore()
  const menuAppStore = useMenuAppStore()
  const layoutType = ref('list')
  const hideHeaderRight = getHideHeaderRightConfig()
  const menuSearchKeyword = ref('')
  const expandSecondaryMenu = ref(false)
  const businessApplicationRuntime = isBusinessApplicationRuntime()
  const { theme, layout, systemInfo, themeStyleToken } = storeToRefs(systemStore)
  const { y: scrollY } = useWindowScroll()
  const state = reactive({
    pure: false,
    collapsed: false,
    openKeys: [] as string[],
    selectedKeys: [] as string[],
  })

  // 壳层通过 props 声明自己的导航模式，优先级高于 system.layout.layout 全局配置。
  // 布局模式属于壳层特征（租户 top / 项目 mix / 应用 side），不能靠共享 store 互相覆盖。
  const layoutModeOverride = ref<LayoutMode | undefined>(undefined)
  const layoutMode = computed<LayoutMode>(() => layoutModeOverride.value ?? layout.value.layout)

  // 顶部菜单使用组件内部的悬停展开状态，undefined 表示不受外部 openKeys 控制。
  const layoutOpenKeys = computed(() => (
    layoutMode.value === 'top' ? undefined : overlaySidebar.value && state.collapsed ? [] : state.openKeys
  ))

  /** 顶部菜单自行管理展开；手机收起产生的空状态不覆盖用户的分组选择。 */
  const handleOpenKeysChange = (keys: string[]) => {
    if (layoutMode.value !== 'top' && !(overlaySidebar.value && state.collapsed)) state.openKeys = keys
  }

  const themeLayout = computed(() => themeStyleToken.value.layout)
  const menuVariant = computed(() => themeLayout.value?.menuVariant || 'classic')
  const routeLayoutClassName = computed(() => {
    const className = [...route.matched]
      .reverse()
      .find(record => record.meta.layoutClassName)
      ?.meta.layoutClassName

    return typeof className === 'string' ? className : ''
  })
  const headerScrolled = computed(() => scrollY.value > 0)
  const showMenuSearch = computed(() => !!themeLayout.value?.showMenuSearch && !state.collapsed)
  const narrow = useMediaQuery('(max-width: 767px)')
  const overlaySidebar = computed(() => narrow.value && layoutMode.value !== 'top')
  // The project navigation yields space on small screens, while its existing toggle remains available.
  watch(
    [narrow, layoutVariant],
    () => {
      if (layoutVariant.value === 'project' || overlaySidebar.value) state.collapsed = narrow.value
    },
    { immediate: true },
  )
  watch(() => route.path, () => {
    if (overlaySidebar.value) state.collapsed = true
  })
  const { layoutConfig } = useResponsiveLayoutDimensions(layout, themeLayout)

  useGlobalHomeAgent(route)

  const isProjectLayout = computed(() => layoutVariant.value === 'project')
  const isProjectWorkspaceHome = computed(() => isProjectLayout.value && isWorkspaceHomePath(route.path))
  const projectAppMenus = computed(() => (
    isProjectLayout.value
      ? (isProjectWorkspaceHome.value ? [] : menuAppStore.activeAppMenus)
      : menuStore.siderMenus
  ))

  const filteredSiderMenus = computed(() => filterMenusByKeyword(
    projectAppMenus.value,
    menuSearchKeyword.value.toLowerCase(),
  ))
  const projectMenus = computed(() => projectAppMenus.value)
  const {
    activePrimaryKey,
    activeMenuKey,
    primaryMenus,
    primarySelectedKeys,
    projectSidebarMenus,
    projectSidebarSelectedKeys,
    mixSelectedKeys,
    projectMixSelectedKeys,
    topSelectedKeys,
    secondaryItems,
    secondarySelectedKey,
    navigatePrimary,
    navigateSecondary,
  } = useProjectNavigation({
    menus: projectMenus,
    filteredMenus: filteredSiderMenus,
    searchKeyword: menuSearchKeyword,
    route,
    router,
  })
  // 当前应用激活的一级菜单存在子菜单时才展开左侧边栏；一级叶子页与工作台/数据概览不显示空侧栏。
  const activeProjectRootHasChildren = computed(() => (
    projectSidebarMenus.value.some(menu => (
      getMenuKey(menu) === activePrimaryKey.value && !!menu.children?.length
    ))
  ))
  const projectHasSider = computed(() => (
    isProjectLayout.value
    && !isProjectWorkspaceHome.value
    && projectAppMenus.value.length > 0
    && (overlaySidebar.value || activeProjectRootHasChildren.value)
  ))
  // 应用默认把子菜单放在内容区。声明侧栏导航的根菜单保留完整的授权树。
  const applicationSidebarMenus = computed(() => projectSidebarMenus.value.map(menu => (
    menu.meta?.applicationSidebar === true ? menu : { ...menu, children: undefined }
  )))
  const applicationSidebarActive = computed(() => (
    projectMenus.value.some(menu => (
      menu.meta?.applicationSidebar === true && getMenuKey(menu) === activePrimaryKey.value
    ))
  ))

  const layoutSelectedKeys = computed(() => {
    if (isProjectLayout.value) {
      if (isProjectWorkspaceHome.value) return []
      return projectHasSider.value && !overlaySidebar.value
        ? projectMixSelectedKeys.value
        : topSelectedKeys.value
    }
    if (layoutMode.value === 'mix') return mixSelectedKeys.value
    return layoutMode.value === 'top' ? topSelectedKeys.value : primarySelectedKeys.value
  })
  // 项目端 side/mix 保留完整树，让二、三级菜单在同一左侧导航内展开。
  const layoutMenuData = computed(() => (
    layoutMode.value === 'top' || isProjectLayout.value
      ? projectSidebarMenus.value
      : primaryMenus.value
  ))
  const sidebarRouteOpenKeys = computed(() => (
    getProjectSidebarOpenKeys(
      layoutVariant.value === 'application' ? applicationSidebarMenus.value : layoutMenuData.value,
      activeMenuKey.value,
      overlaySidebar.value ? 'side' : layoutMode.value,
    )
  ))

  // 仅导航上下文变化时补齐祖先分组；手动收起、查询参数变化和等价菜单刷新不重置展开状态。
  watch(
    [() => route.path, activePrimaryKey, layoutMode, layoutVariant, sidebarRouteOpenKeys],
    ([path, root, mode, variant, requiredKeys], previous) => {
      if (mode === 'top') return

      const [oldPath, oldRoot, oldMode, oldVariant, oldKeys] = previous || []
      const sameContext = root === oldRoot && mode === oldMode && variant === oldVariant
      if (sameContext && path === oldPath
        && requiredKeys.length === oldKeys?.length
        && requiredKeys.every((key, index) => key === oldKeys[index])) return

      const newlyRequiredKeys = sameContext && path === oldPath
        ? requiredKeys.filter(key => !oldKeys?.includes(key))
        : requiredKeys
      state.openKeys = sameContext
        ? [...new Set([...state.openKeys, ...newlyRequiredKeys])]
        : requiredKeys
    },
    { immediate: true },
  )
  const logoWidth = computed(() => {
    const width = !state.collapsed && !overlaySidebar.value ? `${config.value.siderWidth}px` : '100%'

    return {
      width,
      minWidth: width,
      maxWidth: width,
    }
  })

  const {
    active: settingsDomainActive,
    enterTarget: enterSettings,
    items: settingsSecondaryItems,
    selectedKey: settingsSecondarySelectedKey,
    visible: settingsDomainVisible,
  } = useProjectSecondaryMenuExtensions(
    PROJECT_SETTINGS_ROUTE_NAME,
  )
  const settingsActive = computed(() => (
    layoutVariant.value === 'project' && settingsDomainActive.value
  ))
  const settingsVisible = computed(() => (
    layoutVariant.value === 'project' && settingsDomainVisible.value
  ))
  const pageSecondaryMenu = provideProjectSecondaryMenu()
  const pageSecondaryMenuActive = computed(() => (
    !settingsActive.value
    && !secondaryItems.value.length
    && !!pageSecondaryMenu.items.value.length
  ))
  const visibleSecondaryGrouped = computed(() => pageSecondaryMenuActive.value && pageSecondaryMenu.grouped.value)
  const visibleSecondaryItems = computed(() => {
    if (settingsActive.value) return settingsSecondaryItems.value
    if (pageSecondaryMenuActive.value) return pageSecondaryMenu.items.value
    if (isProjectLayout.value) return []
    return layoutMode.value === 'top' ? [] : secondaryItems.value
  })
  const visibleSecondarySelectedKey = computed(() => {
    if (settingsActive.value) return settingsSecondarySelectedKey.value
    return pageSecondaryMenuActive.value
      ? pageSecondaryMenu.selectedKey.value
      : secondarySelectedKey.value
  })
  // 显式注册的分组页面导航使用侧栏；租户壳层的其他导航继续沿用顶部模式。
  const secondaryTabPosition = computed(() => (
    pageSecondaryMenuActive.value && pageSecondaryMenu.grouped.value
      ? 'left'
      : settingsActive.value || layoutVariant.value !== 'project' ? 'top' : 'left'
  ))

  const effectiveLayoutMode = computed<LayoutMode>(() => (
    isProjectLayout.value
      ? (projectHasSider.value ? 'mix' : 'top')
      : layoutMode.value
  ))

  const config = computed(() => ({
    ...layoutConfig.value,
    headerHeight: 52,
    siderWidth: 240,
    collapsedWidth: 76,
    fixSiderbar: !overlaySidebar.value,
    theme: theme.value,
    layout: effectiveLayoutMode.value,
    menuData: layoutMenuData.value,
    // 进入应用时，顶栏展示应用的一级菜单，左侧展示选中一级菜单下的子菜单；工作台/数据概览由 HeaderWorkspaceNav 接管顶栏。
    splitMenus: isProjectLayout.value
      ? (projectHasSider.value && !overlaySidebar.value)
      : (effectiveLayoutMode.value === 'mix' && !overlaySidebar.value),
    topHeaderMenuRender: isProjectLayout.value
      ? (isProjectWorkspaceHome.value
        ? () => h(HeaderWorkspaceNav)
        : (overlaySidebar.value ? () => null : undefined))
      : (overlaySidebar.value ? () => null : undefined),
    classNames: {
      'cloud-project': true,
      'cloud-project--collapsed': state.collapsed,
      'cloud-project--narrow': overlaySidebar.value,
      'cloud-project--no-sider': isProjectLayout.value && !projectHasSider.value,
      'cloud-project--workspace-home': isProjectWorkspaceHome.value,
      [`jet-layout-menu-${menuVariant.value}`]: true,
      [`cloud-layout-${effectiveLayoutMode.value}`]: true,
      [`cloud-layout-variant-${layoutVariant.value}`]: true,
    },
  }))

  const goBack = () => {
    if (isSubApp) {
      getLayoutMicroApp()?.getGlobalData?.()?.api?.routerFallback?.()
      return
    }

    routerFallback()
  }
  const handlePrimaryMenuClick = ({ item, key }: PrimaryMenuClickEvent) => {
    navigatePrimary(String(item?.path || item?.key || key))
  }
  const selectVisibleSecondaryItem = (key: string) => {
    if (pageSecondaryMenuActive.value) {
      pageSecondaryMenu.select(key)
      return
    }

    navigateSecondary(key)
  }

  getLayoutMicroApp()?.addDataListener?.((data) => {
    if (data.layoutType) layoutType.value = String(data.layoutType)
  }, true)

  watchEffect(() => {
    const paths = (
      route.meta.breadcrumb || route.meta.breadcrumbCache || []
    ) as ProjectBreadcrumbRoute[]
    const selectedPaths = paths
      .map(item => item.path)
      .filter((path): path is string => !!path)

    state.selectedKeys = selectedPaths
    if (route.query?.layout === 'false') state.pure = true
  })

  return {
    applicationSidebarActive,
    applicationSidebarMenus,
    applicationSidebarSelectedKeys: projectSidebarSelectedKeys,
    businessApplicationRuntime,
    config,
    enterSettings,
    expandSecondaryMenu,
    handleOpenKeysChange,
    handlePrimaryMenuClick,
    headerScrolled,
    hideHeaderRight,
    layout,
    layoutMode,
    layoutModeOverride,
    layoutOpenKeys,
    layoutSelectedKeys,
    layoutType,
    layoutVariant,
    logoWidth,
    onClick: () => undefined,
    renderPrimaryMenuGroup,
    routeLayoutClassName,
    secondaryTabPosition,
    selectVisibleSecondaryItem,
    showMenuSearch,
    isProjectWorkspaceHome,
    narrow,
    projectHasSider,
    state,
    settingsActive,
    settingsVisible,
    systemInfo,
    visibleSecondaryItems,
    visibleSecondaryGrouped,
    visibleSecondarySelectedKey,
    goBack,
  }
}

export type BasicLayoutController = ReturnType<typeof useBasicLayoutController>
