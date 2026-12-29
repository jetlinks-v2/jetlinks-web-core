import {
  isNavigationFailure,
  NavigationFailureType,
  type RouteLocationNormalizedLoaded,
  type RouteRecordRaw,
} from 'vue-router'
import router from '@jetlinks-web-core/router'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import type {
  HomeAgentCapability,
  HomeAgentCapabilityContext,
  HomeAgentCapabilityProvider,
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
    const entry: HomeAgentMenuEntry | undefined = code && title
      ? {
        code,
        name: code,
        title,
        routeName,
        path: normalizeText(menu?.path) || undefined,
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

const mergeCapabilities = (
  groups: { provider?: HomeAgentCapabilityProvider; capabilities: HomeAgentCapability[] }[],
  context: HomeAgentCapabilityContext,
  providerSkillDiscovery = false,
) => {
  const merged = new Map<string, HomeAgentCapability>()
  const typeOwners = new Map<string, HomeAgentCapabilityProvider>()
  for (const { provider, capabilities } of groups) {
    for (const item of capabilities) {
      const capability = normalizeCapability(item)
      if (!capability) continue
      const previous = merged.get(capability.id)
      merged.set(capability.id, previous ? { ...previous, ...capability } : capability)
      if (!providerSkillDiscovery || !provider) continue
      // The catalog merges duplicate ids. A replacement cannot borrow an earlier type or menu grant.
      if (capability.metadata && (!previous || isCapabilityVisible(capability, context))) {
        typeOwners.set(capability.id, provider)
      } else {
        typeOwners.delete(capability.id)
      }
    }
  }
  const capabilities = [...merged.values()].sort((a, b) => (
    (a.order || 0) - (b.order || 0)
    || a.id.localeCompare(b.id)
  ))
  return { capabilities, typeOwners }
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

const createFindMenu = (menus: HomeAgentMenuEntry[]) => (value: string) => {
  const normalized = normalizeKeyword(value)
  if (!normalized) return undefined
  return menus.find(menu => (
    normalizeKeyword(menu.code) === normalized
    || normalizeKeyword(menu.routeName) === normalized
    || normalizeKeyword(menu.path) === normalized
    || normalizeKeyword(menu.title) === normalized
  ))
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

/** The conversation confirms a menu from its earlier snapshot. Only this action needs a fresh target and arrival. */
export const openApprovedHomeAgentMenu = async (
  value: string,
  approved: HomeAgentMenuEntry,
  navigation: HomeAgentNavigationOptions,
  contextAdapter?: HomeAgentContextAdapter,
) => {
  const menu = createFindMenu(collectHomeAgentVisibleMenus({ contextAdapter }))(value)
  if (!menu || menu.code !== approved.code || menu.routeName !== approved.routeName || menu.path !== approved.path) {
    return false
  }
  if (contextAdapter?.navigateToMenu) return contextAdapter.navigateToMenu(value, navigation)

  const failure = await pushMenuTarget(menu.routeName, menu.path, navigation)
  if (failure !== undefined && !isNavigationFailure(failure, NavigationFailureType.duplicated)) return false
  const current = router.currentRoute.value
  // A guard can redirect to the page already open, which Vue Router reports as duplicated.
  if ((failure?.to ?? current).redirectedFrom) return false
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
  const latestUserMessage = options.getLatestUserMessage?.()
  const context: HomeAgentCapabilityContext = {
    currentRoute: buildCurrentRouteSummary(),
    currentView: resolveCurrentView(options) || undefined,
    ...(latestUserMessage?.content ? { latestUserMessage } : {}),
    menus,
    capabilities: [],
    findMenu,
    navigateToMenu: createMenuNavigator(findMenu, options),
    navigateToRoute: createRouteNavigator(options),
  }
  const providers = homeAgentCapabilityRegistry.getProviders(options.providerScopes || 'home')
  const groups = providers.map(provider => ({
    provider,
    capabilities: readHomeAgentProviderContribution(
      provider.id,
      'capabilities',
      () => provider.getCapabilities?.(context),
    ),
  }))
  const { capabilities, typeOwners } = mergeCapabilities([
    { capabilities: [...menus.map(menuToCapability), ...resolveMaybeArray(options.extraCapabilities)] },
    ...groups,
  ], context, options.providerSkillDiscovery)
  context.capabilities = capabilities.filter(capability => isCapabilityVisible(capability, context))
  const objectTypes = new Map<HomeAgentCapabilityProvider, Set<string>>()
  if (options.providerSkillDiscovery) {
    for (const capability of context.capabilities) {
      const owner = typeOwners.get(capability.id)
      if (!owner) continue
      const value = capability.metadata?.objectType
      const type = typeof value === 'string' && value.trim()
      if (!type) continue
      const types = objectTypes.get(owner) || new Set<string>()
      types.add(type)
      objectTypes.set(owner, types)
    }
  }
  return { context, providers, objectTypes }
}

export const createHomeAgentContext = (
  options: HomeAgentRuntimeOptions = {},
): HomeAgentCapabilityContext => createHomeAgentAssembly(options).context

const findPathPermissionAnchor = (path: string, context: HomeAgentCapabilityContext) => {
  const routePath = normalizeText(path).split('?')[0]
  if (!routePath) return undefined
  return context.menus.find((menu) => {
    const menuPath = normalizeText(menu.path)
    return menuPath && (routePath === menuPath || routePath.startsWith(`${menuPath}/`))
  })
}

export const findHomeAgentRoutePermissionAnchor = (
  routeLink: HomeAgentRouteLink,
  context: HomeAgentCapabilityContext,
) => {
  if (routeLink.menuCode) return context.findMenu(routeLink.menuCode)
  if (routeLink.routeName) return context.findMenu(routeLink.routeName)
  if (routeLink.path) return findPathPermissionAnchor(routeLink.path, context)
  return undefined
}
