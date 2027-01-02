import {
  isNavigationFailure,
  NavigationFailureType,
  type RouteLocationNormalizedLoaded,
  type RouteRecordRaw,
} from 'vue-router'
import router from '@jetlinks-web-core/router'
import { getProjectCodeFromLocation, getProjectIdFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import type { AiClientToolExecutionContext } from './clientTools'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import type {
  HomeAgentCapability,
  HomeAgentCapabilityContext,
  HomeAgentContextAdapter,
  HomeAgentMenuEntry,
  HomeAgentNavigationOptions,
  HomeAgentRouteLink,
  HomeAgentRuntimeOptions,
} from './homeAgentContracts'
import { homeAgentCapabilityRegistry } from './homeAgentRegistry'
import {
  isPlainRecord,
  normalizeKeyword,
  normalizeRouteKey,
  normalizeText,
  readHomeAgentProviderContribution,
  resolveMaybeArray,
  uniqueStrings,
} from './homeAgentShared'

const normalizeRouteTitle = (
  route?: RouteLocationNormalizedLoaded | RouteRecordRaw | Record<string, any>,
) => {
  const meta = (route?.meta || {}) as Record<string, any>
  return normalizeText(meta.title || route?.name || route?.path)
}

const resolveMenuTitle = (menu: Record<string, any>) => (
  normalizeText(menu?.meta?.title || menu?.title || menu?.name || menu?.code || menu?.path)
)

const resolveMenuCode = (menu: Record<string, any>) => (
  normalizeText(menu?.code || menu?.name || menu?.routeName || menu?.path)
)

const resolveMenuRouteName = (menu: Record<string, any>) => (
  normalizeText(menu?.routeName || menu?.name || menu?.code)
)

const flattenVisibleMenus = (
  source: Record<string, any>[],
  parents: HomeAgentMenuEntry[] = [],
) => {
  const result: HomeAgentMenuEntry[] = []
  source.forEach((menu) => {
    const code = resolveMenuCode(menu)
    const title = resolveMenuTitle(menu)
    const routeName = resolveMenuRouteName(menu)
    // 部分项目菜单仅提供 url，外部地址和 URL 参数不进入能力目录。
    const localUrl = normalizeText(menu?.url)
    const entry: HomeAgentMenuEntry | undefined = code && title
      ? {
        code,
        name: code,
        title,
        routeName,
        path: normalizeText(menu?.path) || (localUrl && !/^(?:[a-z][\w+.-]*:|\/\/)|[?#]/i.test(localUrl) ? localUrl : undefined),
        breadcrumb: [...parents.map(item => item.title), title],
        keywords: uniqueStrings([
          code,
          title,
          routeName,
          menu?.path,
          menu?.meta?.title,
          ...parents.flatMap(item => [item.code, item.title]),
        ]),
      }
      : undefined

    if (entry) result.push(entry)
    const children = Array.isArray(menu?.children) ? menu.children : []
    if (children.length) {
      result.push(...flattenVisibleMenus(children, entry ? [...parents, entry] : parents))
    }
  })
  return result
}

export const collectHomeAgentVisibleMenus = (options?: HomeAgentRuntimeOptions) => {
  const adaptedMenus = options?.contextAdapter?.getMenus?.()
  if (Array.isArray(adaptedMenus)) return flattenVisibleMenus(adaptedMenus)
  const menus = useMenuStore().siderMenus
  return flattenVisibleMenus(Array.isArray(menus) ? menus as any[] : [])
}

const menuToCapability = (menu: HomeAgentMenuEntry): HomeAgentCapability => ({
  id: `menu:${menu.code}`,
  name: menu.title,
  description: menu.breadcrumb.join(' / '),
  kind: 'menu',
  category: 'menu',
  keywords: menu.keywords,
  menuCode: menu.code,
  routeName: menu.routeName,
  path: menu.path,
})

const normalizeCapability = (item: HomeAgentCapability): HomeAgentCapability | undefined => {
  const id = normalizeText(item?.id)
  const name = normalizeText(item?.name)
  if (!id || !name) return undefined

  return {
    ...item,
    id,
    name,
    kind: item.kind || 'feature',
    keywords: uniqueStrings([
      ...(item.keywords || []),
      item.id,
      item.name,
      item.description,
      item.category,
      item.menuCode,
      item.routeName,
      item.path,
      item.clientId,
      item.clientType,
    ]),
  }
}

const mergeCapabilities = (items: HomeAgentCapability[]) => {
  const merged = new Map<string, HomeAgentCapability>()
  for (const item of items) {
    const capability = normalizeCapability(item)
    if (!capability) continue
    const previous = merged.get(capability.id)
    merged.set(capability.id, previous ? { ...previous, ...capability } : capability)
  }
  return [...merged.values()].sort((a, b) => (
    (a.order || 0) - (b.order || 0)
    || a.id.localeCompare(b.id)
  ))
}

const getCapabilityMenuAnchors = (capability: HomeAgentCapability) => uniqueStrings([
  capability.menuCode,
  capability.routeName,
  capability.path,
  capability.metadata?.menuCode,
  capability.metadata?.routeName,
  capability.metadata?.path,
])

const isCapabilityVisible = (
  capability: HomeAgentCapability,
  context: HomeAgentCapabilityContext,
) => {
  if (capability.kind === 'menu') return true
  const anchors = getCapabilityMenuAnchors(capability)
  return !anchors.length || anchors.some(anchor => !!context.findMenu(anchor))
}

const buildCurrentRouteSummary = () => {
  const current = router.currentRoute.value
  return {
    name: normalizeText(current.name),
    path: current.path,
    fullPath: current.fullPath,
    title: normalizeRouteTitle(current),
  }
}

const resolveCurrentView = (options?: HomeAgentRuntimeOptions) => (
  typeof options?.currentView === 'function'
    ? normalizeText(options.currentView())
    : normalizeText(options?.currentView)
)

const findMenuFromStore = (value: string) => {
  const text = normalizeText(value)
  return text ? useMenuStore().getMenu(text) || undefined : undefined
}

const matchMenus = (menus: HomeAgentMenuEntry[], value: string) => {
  const normalized = normalizeKeyword(value)
  if (!normalized) return []
  const byCode = menus.filter(menu => normalizeKeyword(menu.code) === normalized)
  if (byCode.length) return byCode
  const byRoute = menus.filter(menu => normalizeKeyword(menu.routeName) === normalized)
  if (byRoute.length) return byRoute
  if (normalized.includes('/')) {
    const path = normalizeRouteKey(normalized)
    return path ? menus.filter(menu => normalizeRouteKey(menu.path) === path) : []
  }
  return menus.filter(menu => normalizeKeyword(menu.path) === normalized || normalizeKeyword(menu.title) === normalized)
}

const createFindMenu = (menus: HomeAgentMenuEntry[]) => (value: string) => {
  const matches = matchMenus(menus, value)
  return matches.length === 1 ? matches[0] : undefined
}

const matchesMenuBreadcrumb = (menu: HomeAgentMenuEntry, value: string) => (
  menu.breadcrumb.length > 1
    && normalizeKeyword(menu.breadcrumb.join(' / ')) === value.split('/').map(normalizeKeyword).join(' / ')
)

/** A model-supplied code never proves a user choice. Match only a full, visible breadcrumb in this turn. */
export const homeAgentMenuChoices = (
  menus: HomeAgentMenuEntry[],
  value: string,
  execution?: AiClientToolExecutionContext,
) => {
  const direct = matchMenus(menus, value)
  const matches = direct.length ? direct : menus.filter(menu => matchesMenuBreadcrumb(menu, value))
  if (!matches.length) return []
  const choices = matches.length === 1
    ? menus.filter(menu => normalizeKeyword(menu.title) === normalizeKeyword(matches[0].title))
    : matches
  if (choices.length < 2) return choices
  const selected = execution?.userInputResolution
  const label = selected ? selected.optionTitle : execution?.userMessage
  if (!label) return choices
  const exact = choices.filter(menu => matchesMenuBreadcrumb(menu, label))
  if (exact.length !== 1 || !matches.includes(exact[0])) return choices
  if (selected && (!selected.interactionId || !selected.requirementFingerprint || !selected.toolCallId
    || selected.optionId !== exact[0].code
    || (selected.executionToolCallId && selected.executionToolCallId !== execution?.logicalToolCallId))) return choices
  return exact
}

const projectScope = () => {
  const { params, query } = router.currentRoute.value
  return getProjectCodeFromLocation?.() || params?.projectId || query?.projectId || getProjectIdFromLocation?.() || ''
}

// Ordinary links locate a view. Page actions and their arguments belong to registered capability entries.
export const isSafeMenuNavigation = ({ params, query }: HomeAgentNavigationOptions) => {
  const valid = (group: unknown, keys: string[]) => group === undefined || (isPlainRecord(group)
    && Object.entries(group).every(([key, value]) => {
      if (key === 'projectId' || key === 'projectCode') return !!value && value === projectScope()
      if (!keys.includes(key)) return false
      if (typeof value === 'number') return Number.isFinite(value)
      return typeof value === 'string' && !!value.trim() && !/[/\\:?#\u0000-\u001f]/.test(value) && value !== '..'
    }))
  return valid(params, ['id', 'tab']) && valid(query, ['tab', 'view', 'type'])
}

const normalizeNavigationOptions = (
  options?: { query?: Record<string, any>; params?: Record<string, any> },
) => ({
  query: isPlainRecord(options?.query) ? options?.query : {},
  params: isPlainRecord(options?.params) ? options?.params : {},
})

const pushMenuTarget = (routeName: string | undefined, path: string | undefined, options?: HomeAgentNavigationOptions) => {
  const navigation = normalizeNavigationOptions(options)
  if (routeName) return useMenuStore().routerPush(routeName, navigation)
  if (path) return router.push({ path, query: navigation.query })
  return false
}

const recheckVisibleMenu = (
  value: string,
  original: HomeAgentMenuEntry | undefined,
  contextAdapter?: HomeAgentContextAdapter,
) => {
  if (!original) return undefined
  const menu = createFindMenu(collectHomeAgentVisibleMenus({ contextAdapter }))(value)
  return menu && menu.code === original.code && menu.routeName === original.routeName && menu.path === original.path
    ? menu : undefined
}

export const openApprovedHomeAgentMenu = async (
  value: string,
  approved: HomeAgentMenuEntry,
  navigation: HomeAgentNavigationOptions,
  contextAdapter?: HomeAgentContextAdapter,
) => {
  const menu = recheckVisibleMenu(value, approved, contextAdapter)
  if (!menu || !isSafeMenuNavigation(navigation)) return false
  if (contextAdapter?.openApprovedMenu) return contextAdapter.openApprovedMenu(menu, navigation)
  if (contextAdapter?.navigateToMenu) return contextAdapter.navigateToMenu(value, navigation)

  const project = projectScope()
  const failure = await pushMenuTarget(menu.routeName, menu.path, navigation)
  if (failure !== undefined && !isNavigationFailure(failure, NavigationFailureType.duplicated)) return false
  const current = router.currentRoute.value
  // A guard can redirect to the page already open, which Vue Router reports as duplicated.
  if ((failure?.to ?? current).redirectedFrom || projectScope() !== project
    || !recheckVisibleMenu(value, approved, contextAdapter)) return false
  return menu.routeName ? current.name === menu.routeName : current.path === menu.path
}

const createMenuNavigator = (
  findMenu: (value: string) => HomeAgentMenuEntry | undefined,
  options?: HomeAgentRuntimeOptions,
) => (value: string, navigationOptions?: HomeAgentNavigationOptions) => {
  if (options?.contextAdapter?.navigateToMenu) {
    return options.contextAdapter.navigateToMenu(value, navigationOptions)
  }
  const text = normalizeText(value)
  if (!text) return false

  const storeMenu = findMenuFromStore(text)
  const menu = findMenu(text)
  const routeName = normalizeText(storeMenu?.routeName || menu?.routeName || storeMenu?.name)
  const pending = pushMenuTarget(routeName || (storeMenu && text), menu?.path, navigationOptions)
  if (pending === false) return false
  void pending?.catch(() => undefined)
  return true
}

const createRouteNavigator = (options?: HomeAgentRuntimeOptions) => (
  routeName: string,
  navigationOptions?: HomeAgentNavigationOptions,
) => {
  if (options?.contextAdapter?.navigateToRoute) {
    return options.contextAdapter.navigateToRoute(routeName, navigationOptions)
  }
  const name = normalizeText(routeName)
  if (!name || !router.hasRoute(name)) return false
  useMenuStore().routerPush(name, normalizeNavigationOptions(navigationOptions))
  return true
}

export const createHomeAgentAssembly = (
  options: HomeAgentRuntimeOptions = {},
) => {
  const menus = collectHomeAgentVisibleMenus(options)
  const findMenu = createFindMenu(menus)
  const project = projectScope()
  const latestUserMessage = options.getLatestUserMessage?.()
  const context: HomeAgentCapabilityContext = {
    currentRoute: buildCurrentRouteSummary(),
    currentView: resolveCurrentView(options) || undefined,
    ...(latestUserMessage?.content ? { latestUserMessage } : {}),
    menus,
    capabilities: [],
    findMenu,
    findCurrentMenu: value => options.isNavigationCurrent?.() !== false && project === projectScope()
      ? recheckVisibleMenu(value, findMenu(value), options.contextAdapter) : undefined,
    navigateToMenu: createMenuNavigator(findMenu, options),
    navigateToRoute: createRouteNavigator(options),
  }
  const providers = homeAgentCapabilityRegistry.getProviders(options.providerScopes || 'home')
  context.capabilities = mergeCapabilities([
    ...menus.map(menuToCapability),
    ...resolveMaybeArray(options.extraCapabilities),
    ...providers.flatMap(provider => readHomeAgentProviderContribution(
      provider.id,
      'capabilities',
      () => provider.getCapabilities?.(context),
    )),
  ]).filter(capability => isCapabilityVisible(capability, context))
  return { context, providers }
}

export const createHomeAgentContext = (
  options: HomeAgentRuntimeOptions = {},
): HomeAgentCapabilityContext => createHomeAgentAssembly(options).context

const findPathPermissionAnchor = (path: string, context: HomeAgentCapabilityContext) => {
  const routePath = normalizeText(path).split(/[?#]/)[0]
  if (!routePath) return undefined
  const matches = context.menus.filter(menu => menu.path && (routePath === menu.path || routePath.startsWith(menu.path + '/')))
    .sort((a, b) => b.path!.length - a.path!.length)
  return matches[0]?.path === matches[1]?.path ? undefined : matches[0]
}

export const findHomeAgentRoutePermissionAnchor = (
  routeLink: HomeAgentRouteLink,
  context: HomeAgentCapabilityContext,
) => {
  if (routeLink.menuCode) {
    const anchor = context.findMenu(routeLink.menuCode)
    if (!anchor || !routeLink.routeName) return undefined
    const target = context.findMenu(routeLink.routeName)
    if (target) return target.code === anchor.code ? anchor : undefined
    // Detail routes without a menu must be children of the visible parent.
    return [anchor.code, anchor.routeName].some(name => name && routeLink.routeName.startsWith(name + '/'))
      ? anchor : undefined
  }
  if (routeLink.routeName) return context.findMenu(routeLink.routeName)
  if (routeLink.path) return findPathPermissionAnchor(routeLink.path, context)
  return undefined
}
