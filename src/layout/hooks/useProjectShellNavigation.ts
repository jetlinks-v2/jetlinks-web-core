import { computed, ref, watch, type ComputedRef } from 'vue'
import type { RouteLocationNormalizedLoaded, RouteMeta, RouteRecordRaw, Router } from 'vue-router'
import i18n from '@jetlinks-web-core/locales'
import {
  DEFAULT_COMING_SOON_MENU_BADGE_I18N_KEY,
  isComingSoonMenuMeta,
} from '@jetlinks-web-core/utils/menuBadge'
import {
  findFirstLeafKey,
  getBreadcrumbPaths,
  getMenuKey,
  normalizeMenuKey,
  toNavigationItem,
  type ProjectNavigationItem,
  type ProjectNavigationRoute,
} from './useProjectNavigation'

export interface ProjectTopbarTab {
  key: string
  name?: string
  label: string
  icon?: string
  path: string
  entryPath: string
  disabled: boolean
  comingSoon: boolean
  badgeText?: string
  external?: boolean
  target?: string
}

export interface ProjectSiderArea {
  key: string
  shortcut?: RouteMeta['siderShortcut']
  name?: string
  label: string
  icon?: string
  path: string
  entryPath: string
  disabled: boolean
  comingSoon: boolean
  badgeText?: string
  external?: boolean
  target?: string
  tabs: ProjectTopbarTab[]
}

export interface ProjectSiderGroup {
  kind: 'single' | 'group'
  key: string
  name?: string
  label: string
  icon?: string
  path: string
  entryPath: string
  disabled: boolean
  comingSoon: boolean
  badgeText?: string
  external?: boolean
  target?: string
  /** 工作台直达入口保留合成二级菜单的键，用于路由高亮。 */
  singleAreaKey?: string
  areas: ProjectSiderArea[]
  /** 工作台直达入口的三级页签，普通分组的页签由各功能区提供。 */
  tabs: ProjectTopbarTab[]
}

export type ProjectTopbarBreadcrumb = { key: string; label: string } & (
  | { current: true; tab?: never }
  | { current: false; tab: ProjectTopbarTab }
)

export interface ProjectTopbarContext {
  mode: 'tabs' | 'title' | 'breadcrumb'
  breadcrumbs?: ProjectTopbarBreadcrumb[]
  areaLabel: string
  title: string
  tabs: ProjectTopbarTab[]
  activeTabKey: string
  isDetail: boolean
  detailTitle: string
  canGoBack: boolean
  backLabel?: string
}

export interface UseProjectShellNavigationOptions {
  menus: ComputedRef<RouteRecordRaw[]>
  route: RouteLocationNormalizedLoaded
  router: Router
  workbenchPath?: string
  workbenchLabel?: ComputedRef<string>
}

interface IndexedNode {
  key: string
  groupKey: string
  areaKey: string
  tabKey: string
  depth: number
  route: RouteRecordRaw
}

const bottomGroupKeys = new Set([
  '/system', 'system', '/organization', '/org', 'organization', 'system/Department', '/templates', '/template-center', 'template-center',
])

const isExternalPath = (path?: string, meta?: RouteMeta): boolean => (
  !!meta?.target || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(path || '')
)

const isMenuHidden = (menu: RouteRecordRaw): boolean => menu.meta?.hideInMenu === true

const isMenuDisabled = (menu: RouteRecordRaw): boolean => (
  menu.meta?.disabled === true || isComingSoonMenuMeta(menu.meta)
)

const resolveBadgeText = (meta?: RouteMeta): string | undefined => {
  if (!isComingSoonMenuMeta(meta)) return undefined
  const badge = meta?.menuBadge
  if (badge?.i18nKey) return String(i18n.global.t(badge.i18nKey))
  if (badge?.text) return String(badge.text)
  return String(i18n.global.t(DEFAULT_COMING_SOON_MENU_BADGE_I18N_KEY))
}

const resolveMenuTitle = (menu: RouteRecordRaw): string => (
  String(menu.meta?.title || menu.name || menu.path || '')
)

const getVisibleChildren = (menu: RouteRecordRaw): RouteRecordRaw[] => {
  if (menu.meta?.hideChildrenInMenu) return []
  return ((menu.children || []) as RouteRecordRaw[]).filter(child => !isMenuHidden(child))
}

const resolveEntryPath = (menu: RouteRecordRaw): string => {
  if (isMenuDisabled(menu)) return ''
  if (isExternalPath(menu.path, menu.meta)) return menu.path
  const leaf = findFirstLeafKey(menu as ProjectNavigationRoute)
  return leaf || getMenuKey(menu as ProjectNavigationRoute)
}

const toTopbarTab = (menu: RouteRecordRaw): ProjectTopbarTab => {
  const key = getMenuKey(menu as ProjectNavigationRoute)
  const comingSoon = isComingSoonMenuMeta(menu.meta)
  return {
    key,
    name: menu.name ? String(menu.name) : undefined,
    label: resolveMenuTitle(menu),
    icon: typeof menu.meta?.icon === 'string' ? menu.meta.icon : undefined,
    path: menu.path,
    entryPath: resolveEntryPath(menu),
    disabled: isMenuDisabled(menu),
    comingSoon,
    badgeText: resolveBadgeText(menu.meta),
    external: isExternalPath(menu.path, menu.meta),
    target: typeof menu.meta?.target === 'string' ? menu.meta.target : undefined,
  }
}

const toSiderArea = (menu: RouteRecordRaw): ProjectSiderArea => {
  const key = getMenuKey(menu as ProjectNavigationRoute)
  const visibleChildren = getVisibleChildren(menu)
  const comingSoon = isComingSoonMenuMeta(menu.meta)
  return {
    key,
    name: menu.name ? String(menu.name) : undefined,
    label: resolveMenuTitle(menu),
    icon: typeof menu.meta?.icon === 'string' ? menu.meta.icon : undefined,
    path: menu.path,
    entryPath: resolveEntryPath(menu),
    disabled: isMenuDisabled(menu),
    comingSoon,
    badgeText: resolveBadgeText(menu.meta),
    external: isExternalPath(menu.path, menu.meta),
    target: typeof menu.meta?.target === 'string' ? menu.meta.target : undefined,
    tabs: visibleChildren.map(toTopbarTab),
  }
}

const buildSiderGroups = (menus: RouteRecordRaw[]): ProjectSiderGroup[] => (
  menus
    .filter(menu => !isMenuHidden(menu))
    .map((menu): ProjectSiderGroup => {
      const key = getMenuKey(menu as ProjectNavigationRoute)
      const visibleChildren = getVisibleChildren(menu)
      const comingSoon = isComingSoonMenuMeta(menu.meta)
      const areas = visibleChildren.flatMap(child => {
        const area = toSiderArea(child)
        const areas = [area]
        if (area.disabled || area.external) return areas
        for (const page of getVisibleChildren(child)) {
          const shortcut = page.meta?.siderShortcut
          if (!shortcut || isMenuDisabled(page) || isExternalPath(page.path, page.meta)) continue
          const query = new URLSearchParams({ [shortcut.field]: shortcut.value })
          const key = `${getMenuKey(page)}?${query}`
          areas.push({ key, shortcut, label: shortcut.label, path: page.path, entryPath: key,
            disabled: false, comingSoon: false, tabs: [] })
        }
        return areas
      })

      // 普通分组保留所有可见子菜单。工作台的 workbench-pages 仅用于组织顶栏页签。
      if (areas.length === 0 || (menu.name === 'workbench-group' && areas.length === 1)) {
        const onlyArea = areas[0]
        return {
          kind: 'single',
          key,
          name: menu.name ? String(menu.name) : undefined,
          label: resolveMenuTitle(menu),
          icon: typeof menu.meta?.icon === 'string' ? menu.meta.icon : undefined,
          path: menu.path,
          entryPath: onlyArea ? onlyArea.entryPath : resolveEntryPath(menu),
          disabled: isMenuDisabled(menu) || (!!onlyArea && onlyArea.disabled),
          comingSoon,
          badgeText: resolveBadgeText(menu.meta),
          external: isExternalPath(menu.path, menu.meta),
          target: typeof menu.meta?.target === 'string' ? menu.meta.target : undefined,
          singleAreaKey: onlyArea?.key,
          areas,
          tabs: onlyArea ? onlyArea.tabs : [],
        }
      }

      return {
        kind: 'group',
        key,
        name: menu.name ? String(menu.name) : undefined,
        label: resolveMenuTitle(menu),
        icon: typeof menu.meta?.icon === 'string' ? menu.meta.icon : undefined,
        path: menu.path,
        entryPath: resolveEntryPath(menu),
        disabled: isMenuDisabled(menu),
        comingSoon,
        badgeText: resolveBadgeText(menu.meta),
        external: isExternalPath(menu.path, menu.meta),
        target: typeof menu.meta?.target === 'string' ? menu.meta.target : undefined,
        areas,
        tabs: [],
      }
    })
)

const buildNavigationIndex = (menus: RouteRecordRaw[]): Map<string, IndexedNode> => {
  const index = new Map<string, IndexedNode>()

  const visit = (
    items: RouteRecordRaw[],
    groupKey = '',
    areaKey = '',
    tabKey = '',
    depth = 1,
  ) => {
    items.forEach((item) => {
      const key = getMenuKey(item as ProjectNavigationRoute)
      const nextGroupKey = groupKey || key
      const nextAreaKey = depth === 2 ? key : areaKey
      const nextTabKey = depth === 3 ? key : tabKey

      if (key) {
        index.set(key, {
          key,
          groupKey: nextGroupKey,
          areaKey: nextAreaKey,
          tabKey: nextTabKey,
          depth,
          route: item,
        })
      }

      if (item.children?.length) {
        visit(item.children as RouteRecordRaw[], nextGroupKey, nextAreaKey, nextTabKey, depth + 1)
      }
    })
  }

  visit(menus)
  return index
}

const resolveActiveNode = (
  index: Map<string, IndexedNode>,
  route: RouteLocationNormalizedLoaded,
): IndexedNode | undefined => {
  const breadcrumbPaths = getBreadcrumbPaths(route)
  for (let i = breadcrumbPaths.length - 1; i >= 0; i -= 1) {
    const hit = index.get(breadcrumbPaths[i])
    if (hit) return hit
  }

  const currentPath = normalizeMenuKey(route.path)
  if (!currentPath) return undefined

  return [...index.values()]
    .filter(node => node.key !== '/' && (currentPath === node.key || currentPath.startsWith(`${node.key}/`)))
    .sort((left, right) => right.key.length - left.key.length)[0]
}

/**
 * 项目端 V6 壳层导航模型：
 * - 左侧全高侧栏承接工作台快捷入口和一、二级菜单，分组互斥展开；
 * - 顶栏左侧承接当前功能区下的三级同级页签（单页功能区显示纯文本标题，详情页仅显示返回与归属面包屑）；
 * - 四级嵌套菜单自动交由内容区二级导航兜底。
 */
export const useProjectShellNavigation = ({
  menus,
  route,
  router,
  workbenchPath = '/workbench',
  workbenchLabel,
}: UseProjectShellNavigationOptions) => {
  const siderGroups = computed(() => buildSiderGroups(menus.value))
  const menuIndex = computed(() => buildNavigationIndex(menus.value))
  const activeNode = computed(() => resolveActiveNode(menuIndex.value, route))

  const normalizedRoutePath = computed(() => normalizeMenuKey(route.path))
  const normalizedWorkbenchPath = normalizeMenuKey(workbenchPath)

  const isWorkbenchGroup = (group: ProjectSiderGroup) => (
    group.name === 'workbench-group' || group.key === normalizedWorkbenchPath || group.entryPath === normalizedWorkbenchPath
  )
  const hasWorkbenchInMenus = computed(() => siderGroups.value.some(isWorkbenchGroup))

  // 仅对显示区域分区，共用完整菜单中的对象和顺序，路由匹配不受分区影响。
  const sections = computed(() => {
    const top: ProjectSiderGroup[] = []
    const main: ProjectSiderGroup[] = []
    const bottom: ProjectSiderGroup[] = []
    for (const group of siderGroups.value) {
      if (isWorkbenchGroup(group) || group.key === '/ai-search-hub' || group.name === 'ai-search-hub') {
        top.push(group)
      } else if (bottomGroupKeys.has(group.key) || bottomGroupKeys.has(group.name ?? '')) {
        bottom.push(group)
      } else {
        main.push(group)
      }
    }
    return { top, main, bottom }
  })
  const pinnedTopGroups = computed(() => sections.value.top)
  const mainSiderGroups = computed(() => sections.value.main)
  const pinnedBottomGroups = computed(() => sections.value.bottom)

  const isWorkbenchActive = computed(() => (
    normalizedRoutePath.value === normalizedWorkbenchPath
    || normalizedRoutePath.value.startsWith(`${normalizedWorkbenchPath}/`)
  ))

  const activeGroupKey = computed(() => (
    isWorkbenchActive.value
      ? siderGroups.value.find(isWorkbenchGroup)?.key ?? normalizedWorkbenchPath
      : activeNode.value?.groupKey || ''
  ))

  const activeGroup = computed(() => (
    siderGroups.value.find(group => group.key === activeGroupKey.value)
  ))

  const activeAreaKey = computed(() => {
    const group = activeGroup.value
    if (!group) return ''
    if (group.kind === 'single') return group.singleAreaKey || group.key
    const shortcut = group.areas.find(area => area.shortcut && normalizeMenuKey(area.path) === normalizedRoutePath.value
      && route.query?.[area.shortcut.field] === area.shortcut.value)
    return shortcut?.key || activeNode.value?.areaKey || ''
  })

  const activeArea = computed(() => {
    const group = activeGroup.value
    if (!group || group.kind === 'single') return undefined
    return group.areas.find(area => area.key === activeAreaKey.value)
  })

  const activeTabKey = computed(() => activeNode.value?.tabKey || '')

  // 单组互斥手风琴：仅在切换到不同一级分组时自动展开目标分组，保留用户在同一上下文内的手动收起态。
  const openGroupKey = ref('')
  watch(
    [activeGroupKey, () => activeGroup.value?.kind],
    ([nextKey, kind], previous) => {
      const [prevKey] = previous || []
      if (nextKey === prevKey) return
      openGroupKey.value = kind === 'group' ? nextKey : ''
    },
    { immediate: true },
  )

  const toggleGroup = (groupKey: string) => {
    openGroupKey.value = openGroupKey.value === groupKey ? '' : groupKey
  }

  const openGroup = (groupKey: string) => {
    if (groupKey) openGroupKey.value = groupKey
  }

  const topbarContext = computed<ProjectTopbarContext>(() => {
    const routeTitle = String(route.meta?.title || '')

    if (isWorkbenchActive.value && !hasWorkbenchInMenus.value) {
      return {
        mode: 'title',
        areaLabel: workbenchLabel?.value || routeTitle || '',
        title: workbenchLabel?.value || routeTitle || '',
        tabs: [],
        activeTabKey: '',
        isDetail: false,
        detailTitle: '',
        canGoBack: false,
      }
    }

    const group = activeGroup.value
    const area = activeArea.value
    const tabs = group?.kind === 'single' ? group.tabs : (area?.tabs || [])
    const matchedTab = tabs.find(tab => tab.key === activeTabKey.value)
    const matchedNode = activeNode.value

    const isExactMatchedPath = !!matchedNode && (
      normalizedRoutePath.value === matchedNode.key
      || (matchedTab && normalizedRoutePath.value === normalizeMenuKey(matchedTab.entryPath))
    )
    const isDetail = !!matchedNode && !isExactMatchedPath && (
      route.meta?.hideInMenu === true
      || normalizedRoutePath.value.startsWith(`${matchedNode.key}/`)
      || matchedNode.depth <= 3
    )

    const fallbackTitle = matchedTab?.label
      || area?.label
      || group?.label
      || routeTitle
      || ''

    const detailTitle = isDetail && routeTitle && routeTitle !== fallbackTitle
      ? routeTitle
      : ''

    const breadcrumbs: ProjectTopbarBreadcrumb[] = []
    if (isDetail) {
      // 工作台直达时仍保留二级入口。由近及远去重，区域与列表共用入口时保留列表。
      const owner = area ?? (group?.kind === 'single' ? group.areas[0] : undefined) ?? group
      const current = detailTitle.trim() || fallbackTitle.trim()
      for (const tab of [matchedTab, owner]) {
        if (!tab?.entryPath || tab.disabled || tab.external) continue
        const label = tab.label.trim()
        if (!label || label === current || tab.entryPath === normalizedRoutePath.value) continue
        if (breadcrumbs.some(item => item.label === label || item.tab?.entryPath === tab.entryPath)) continue
        breadcrumbs.unshift({ key: tab.key, label, tab, current: false })
      }
      breadcrumbs.push({ key: normalizedRoutePath.value, label: current, current: true })
    }

    return {
      mode: isDetail ? 'breadcrumb' : tabs.length > 1 ? 'tabs' : 'title',
      breadcrumbs: isDetail ? breadcrumbs : undefined,
      areaLabel: area?.label || group?.label || fallbackTitle,
      title: fallbackTitle,
      tabs,
      activeTabKey: matchedTab?.key || '',
      isDetail,
      detailTitle,
      canGoBack: isDetail,
    }
  })

  // 四级路由兜底：当前激活的三级页签自身仍含可见子页面时，交由内容区二级菜单展示。
  const fourthLevelItems = computed<ProjectNavigationItem[]>(() => {
    const tabKey = activeTabKey.value
    if (!tabKey) return []
    const tabNode = menuIndex.value.get(tabKey)?.route
    if (!tabNode) return []
    const children = getVisibleChildren(tabNode)
    if (!children.length) return []
    return children
      .map(child => toNavigationItem(child as ProjectNavigationRoute))
      .filter((item): item is ProjectNavigationItem => !!item)
  })

  const fourthLevelSelectedKey = computed(() => {
    const node = activeNode.value
    if (!node || node.depth < 4) return ''
    return fourthLevelItems.value.some(item => item.key === node.key) ? node.key : ''
  })

  const navigateToTarget = (
    targetPath: string,
    options?: { disabled?: boolean; external?: boolean; target?: string; allowReselectSelf?: boolean },
  ) => {
    if (!targetPath || options?.disabled) return

    if (options?.external) {
      if (typeof window !== 'undefined') {
        window.open(targetPath, options.target || '_blank', 'noopener,noreferrer')
      }
      return
    }

    const normalized = normalizeMenuKey(targetPath)
    if (!normalized) return
    if (!options?.allowReselectSelf && normalized === normalizedRoutePath.value) return
    // push 失败仍由 Router onError 负责提示和清理 loading，这里消费拒绝避免泄漏未捕获 Promise。
    void router.push(normalized).catch(() => undefined)
  }

  const navigateWorkbench = () => {
    // 品牌按钮在没有安装工作台的构建中仍可返回项目首页。
    const group = siderGroups.value.find(isWorkbenchGroup)
    navigateToTarget(group?.entryPath || (router.hasRoute('project/Workbench') ? normalizedWorkbenchPath : '/'))
  }

  const navigateGroup = (group: ProjectSiderGroup) => {
    if (group.disabled) return
    if (group.kind === 'group') {
      toggleGroup(group.key)
      return
    }
    // 单行入口已处于当前上下文且不在详情页时保留当前页与查询条件。
    if (group.key === activeGroupKey.value && !topbarContext.value.isDetail) return
    navigateToTarget(group.entryPath, {
      disabled: group.disabled,
      external: group.external,
      target: group.target,
    })
  }

  const navigateArea = (area: ProjectSiderArea) => {
    if (area.disabled) return
    if (area.key === activeAreaKey.value && !topbarContext.value.isDetail) return
    navigateToTarget(area.entryPath, {
      disabled: area.disabled,
      external: area.external,
      target: area.target,
      allowReselectSelf: !!activeArea.value?.shortcut,
    })
  }

  const navigateTab = (tab: ProjectTopbarTab) => {
    if (tab.disabled) return
    if (tab.key === activeTabKey.value && !topbarContext.value.isDetail) return
    // 仅复用同一列表的上次筛选、分页和锚点，避免把详情参数带给其他入口。
    if (topbarContext.value.isDetail && !tab.external) {
      const previous = router.options?.history.state.back
      if (typeof previous === 'string' && previous.split(/[?#]/, 1)[0] === tab.entryPath) {
        void router.push(previous).catch(() => undefined)
        return
      }
    }
    navigateToTarget(tab.entryPath, {
      disabled: tab.disabled,
      external: tab.external,
      target: tab.target,
    })
  }

  return {
    siderGroups,
    pinnedTopGroups,
    mainSiderGroups,
    pinnedBottomGroups,
    hasWorkbenchInMenus,
    isWorkbenchActive,
    activeGroupKey,
    activeAreaKey,
    activeTabKey,
    openGroupKey,
    topbarContext,
    fourthLevelItems,
    fourthLevelSelectedKey,
    toggleGroup,
    openGroup,
    navigateWorkbench,
    navigateGroup,
    navigateArea,
    navigateTab,
    navigateToTarget,
  }
}
