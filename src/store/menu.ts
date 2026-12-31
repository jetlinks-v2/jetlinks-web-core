import { defineStore } from 'pinia'
import type { RouteRecordRaw, RouteRecordRedirectOption } from 'vue-router'
import router from '@jetlinks-web-core/router'
import { setParamsValue } from '@jetlinks-web/hooks'
import { onlyMessage } from '@jetlinks-web/utils'
import {
  getApplicationRuntimeEntry,
  isFromCloud,
  isProjectRuntime,
  normalizeProjectRuntimePath,
} from '@jetlinks-web-core/utils'
import { getOwnMenuThree, readOwnMenuTree } from '@jetlinks-web-core/api/system/menu'
import { getGlobModules } from '@jetlinks-web-core/router/globModules'
import { getExtraRouters } from '@jetlinks-web-core/router/extraMenu'
import i18n from '@jetlinks-web-core/locales'
import { getMenuSourceTexts } from '@jetlinks-web-core/utils/menuLocale'
import { builtInLanguage, DEFAULT_LANGUAGE } from '@jetlinks-web-core/locales/translation/languages'
import { getProjectIdFromLocation, isCloudTenantRuntime, isSaaSProjectRuntime } from '@jetlinks-web-core/utils/project-runtime'
import {
  normalizeModuleAppId,
  resolveMenuApplicationScope,
  type MenuApplicationScope,
} from '@jetlinks-web-core/utils/application-scope'
import type { MenuFilterConditions, MenuItem } from '@jetlinks-web-core/types/module'
import { createMenuStoreRuntime } from './menuRuntime'
import { applyModuleMenuFilters } from './menuFilters'
import { reconcileAuthorizedMenuLayout } from '../utils/module-menu-layout'
import { getModulesMenu } from '../utils/modules'
import {
  annotateBusinessAppCodeFromCatalog,
  extractBusinessAppSubtree,
  hasVisibleAccessibleLeaf,
  splitStandaloneBusinessAppMenus,
  type StandaloneBusinessAppMenuMap,
} from '../utils/businessAppMenu'
import {
  getCoreRouteOverrideMenus,
  getFirstMenuPath,
  prepareMicroApplicationMenus,
  reuseWorkbenchRoute,
  withTenantLayout,
} from './menuHelpers'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { useApplication } from './application'
import { OWNER_KEY } from '@jetlinks-web-core/utils/consts'
import { forbiddenLocation } from '@jetlinks-web-core/router/forbidden'

type OptionsType = {
  params?: Record<string, any>
  query?: Record<string, any>
}

type ProjectMenuItem = {
    code: string
    name: string
    url: string
    icon?: string
    options?: Record<string, any>
    meta?: Record<string, any>
    children?: ProjectMenuItem[]
    [key: string]: any
}

type QueryMenusOptions = {
  applicationScope?: MenuApplicationScope
  /** 固定行业模块 appId；设置后菜单按 owner='app' && appId 过滤且不附带 X-Asset-Scope: business_application 请求头。 */
  moduleAppId?: string
  conditions?: MenuFilterConditions
  /** 提交路由、菜单和按钮权限前的最后一次有效性复核，返回 false 时保留当前运行态。 */
  shouldApply?: () => boolean
  /** 在清空旧路由和提交菜单权限前同步执行的外部准备（如凭证存储交接）；抛错或返回 false 时旧运行态完全保留。 */
  beforeCommit?: () => boolean | void
  /** 与路由、菜单和按钮权限在同一同步时序原子执行的提交回调。 */
  onCommitted?: (firstMenuPath?: string) => void
}

type QueryMenusInput = MenuApplicationScope | QueryMenusOptions

const $t = i18n.global.t

// componentCode 定位复用页面（如发布菜单），不能当作废弃的权限别名删除。
const LEGACY_PROJECT_MENU_OPTION_KEYS = ['authCode', 'authCodes']

export const buildOwnMenuQueryTerms = (
  applicationScope: MenuApplicationScope,
  moduleAppId?: string,
): Array<{ column: string; value: string }> => {
  const normalizedModuleAppId = normalizeModuleAppId(moduleAppId)
  if (normalizedModuleAppId) {
    // 四个固定行业业务应用模块已统一迁入 owner='iot'，由前端按 options.meta.businessAppCode 提取独立模块菜单树。
    return [{ column: 'owner', value: OWNER_KEY }]
  }
  const termsItems = {
    column: 'owner',
    value: applicationScope ? 'app' : OWNER_KEY,
  }
  return [termsItems]
}

const isQueryMenusOptions = (value: QueryMenusInput): value is QueryMenusOptions => (
  !!value
  && typeof value === 'object'
  && !Array.isArray(value)
)

const resolveQueryMenusOptions = (
  value?: QueryMenusInput,
  conditions?: MenuFilterConditions,
): QueryMenusOptions => (
  isQueryMenusOptions(value)
    ? value
    : { applicationScope: value, conditions }
)

const resolveRequestedMenuTarget = (queryOptions: QueryMenusOptions) => {
  const explicitModuleAppId = normalizeModuleAppId(queryOptions.moduleAppId)
  if (explicitModuleAppId) {
    return {
      moduleAppId: explicitModuleAppId,
      applicationScope: false as MenuApplicationScope,
    }
  }
  if (queryOptions.applicationScope !== undefined) {
    return {
      moduleAppId: undefined,
      applicationScope: queryOptions.applicationScope,
    }
  }
  const entry = getApplicationRuntimeEntry()
  if (entry.type === 'application' && entry.kind === 'module') {
    return {
      moduleAppId: entry.applicationId,
      applicationScope: false as MenuApplicationScope,
    }
  }
  return {
    moduleAppId: undefined,
    applicationScope: (entry.applicationId || false) as MenuApplicationScope,
  }
}

/**
 * 处理侧边栏路由，生成面包屑数据
 * @param route
 * @param parent
 */
export function handleSiderBreadcrumb(route: RouteRecordRaw[], parent?: Record<string, any>): RouteRecordRaw[] {
  return route.map(item => {

    // 面包屑处理
    const breadcrumb = []
    if (parent?.breadcrumb) {
      breadcrumb.push(...parent.breadcrumb)
    }
    const meta = item.meta ??= {}
    breadcrumb.push({ name: item.name, breadcrumbName: meta.title ?? '', path: item.path })
    meta.breadcrumb = breadcrumb

    if (item.children) {
      item.children = handleSiderBreadcrumb(item.children, item?.meta)
    }
    return item
  })
}

const hasRegisteredRoute = (route: RouteRecordRaw) => {
  if (route.name) {
    return router.hasRoute(route.name)
  }

  return router.getRoutes().some(item => item.path === route.path)
}

const registerMenuRoute = (route: RouteRecordRaw) => {
  if (!route.path?.startsWith('/') || hasRegisteredRoute(route)) {
    return
  }

  return router.addRoute(route.name === 'workbench-group' && router.hasRoute('project/Workbench')
    ? reuseWorkbenchRoute(route) : route)
}

const omitLegacyProjectMenuAliases = (source?: Record<string, any>) => {
  if (!source) return source

  // 路由身份仍以服务端 code/url 为准，只移除旧壳层的权限别名，保留显式组件定位。
  const result = { ...source }
  LEGACY_PROJECT_MENU_OPTION_KEYS.forEach(key => {
    delete result[key]
  })
  return result
}

const normalizeProjectMenuUrl = (item: any): any => ({
  ...omitLegacyProjectMenuAliases(item),
  url: typeof item.url === 'string' ? normalizeProjectRuntimePath(item.url) : item.url,
  meta: omitLegacyProjectMenuAliases(item.meta),
  options: item.options
    ? {
        ...omitLegacyProjectMenuAliases(item.options),
        meta: omitLegacyProjectMenuAliases(item.options.meta),
      }
    : item.options,
  children: item.children?.map(normalizeProjectMenuUrl),
})

const prepareRuntimeMenus = (menus: any[]) => (
  isProjectRuntime()
    ? menus.map(normalizeProjectMenuUrl)
    : menus
)

export const useMenuStore = defineStore('menu', () => {
  const app = useApplication()
  const userStore = useUserStore()
  const rawMenus = ref<ProjectMenuItem[]>([])
  const projectId = ref()
  const standaloneBusinessAppMenus = ref<StandaloneBusinessAppMenuMap>({})
  let pendingStandaloneBusinessAppMenus: StandaloneBusinessAppMenuMap = {}
  const hasCloudTenantEntry = () => isCloudTenantRuntime() && router.hasRoute('saas-tenant-root')
  const tenantWorkspace = computed(() => hasCloudTenantEntry() && !userStore.isSubAccount
    ? getCoreRouteOverrideMenus({ hasResponeMenu: false }).find(route => route.name === 'saas-console')
    : undefined)
  const tenantNavigation = computed(() => tenantWorkspace.value?.children ?? [])
  const tenantMenuFailed = ref(false)
  const recentTenantPaths = ref<string[]>([])
  const hasProjectAccountEntry = () => isSaaSProjectRuntime() && router.hasRoute('account/center')
  const hasStandaloneMenuEntries = (map: StandaloneBusinessAppMenuMap) => (
    Object.values(map).some(items => hasVisibleAccessibleLeaf(items))
  )

  const runtime = createMenuStoreRuntime({
    getAsyncRoutes: getGlobModules,
    resolveExtraMenus: () => getExtraRouters(),
    prepareMenus: prepareRuntimeMenus,
    registerRoute: route => registerMenuRoute(withTenantLayout(route, tenantWorkspace.value?.component)),
    routerPush: (name, options?: OptionsType) => {
      const _query = options?.query || {}
      const _params = options?.params || {}
      setParamsValue(name, _params)
      const runtimeProjectId = getProjectIdFromLocation()
      if (runtimeProjectId && !isFromCloud()) {
        // Menu navigation runs outside component setup, so use the router singleton and carry project context explicitly.
        return router.push({
          name,
          params: {
            ..._params,
            projectId: _params.projectId || runtimeProjectId,
          },
          query: _query,
        })
      }

      return router.push({
        name,
        params: _params,
        query: _query,
      })
    },
    afterHandleMenus: (context) => {
      if (hasCloudTenantEntry()) {
        if (!context.hasResponseMenu) context.menus = tenantNavigation.value
      } else {
        const overrideMenus = getCoreRouteOverrideMenus({
          hasResponeMenu: !!context.sourceMenus.length,
        })
        const overrideMenuKeys = new Set(context.menus.map(item => item.name))
        const mergedMenus = [
          ...overrideMenus.filter(item => {
            const key = item.name
            if (overrideMenuKeys.has(key)) return false
            overrideMenuKeys.add(key)
            return true
          }),
          ...context.menus,
        ]

        if (!router.hasRoute('saas-tenant-root')) {
          const firstPath = getFirstMenuPath(context.menuRoutes)
          const hasStandalone = hasStandaloneMenuEntries(pendingStandaloneBusinessAppMenus)
          // 独立构建可能没有提供工作台的模块，此时仍落到首个可访问页面。
          const isProject = getApplicationRuntimeEntry().type === 'project'
          const workbench = context.menuRoutes.find(route => route.name === 'workbench-group')
          const workbenchPath = workbench ? getFirstMenuPath([workbench])
            : router.hasRoute('project/Workbench') ? '/workbench' : undefined
          const defaultRootRedirect: RouteRecordRedirectOption = firstPath
            ? (isProject && workbenchPath ? workbenchPath : firstPath)
            : (isProject && hasStandalone && workbenchPath)
              ? workbenchPath
              // 空授权只改变登录落点，个人中心不计入业务菜单或按钮权限。
              : hasProjectAccountEntry()
                ? { name: 'account/center', query: { tab: 'BasicInfo' } }
                : (to => forbiddenLocation(to.query, true))
          context.menuRoutes.push({
            path: '/',
            redirect: defaultRootRedirect,
          })
        }

        context.menus = mergedMenus
      }

      router.getRoutes().forEach(item => {
        if (typeof item.name !== 'string' || !item.path || !item.meta?.title) return
        if (context.managedRouteNames.has(item.name)) return
        if (!context.menuMap.has(item.name)) {
          context.menuMap.set(item.name, { path: item.path, title: item.meta.title, routeName: item.name })
        }
      })
    },
  })

  const firstMenuPath = computed(() => {
    const resolvedFirst = getFirstMenuPath(
      runtime.menu.value,
      hasCloudTenantEntry()
        ? path => router.resolve(path).meta.runtimeScope === 'tenant'
        : undefined,
    )
    if (resolvedFirst) return resolvedFirst
    if (!hasCloudTenantEntry()
      && getApplicationRuntimeEntry().type === 'project'
      && hasStandaloneMenuEntries(standaloneBusinessAppMenus.value)
      && router.hasRoute('project/Workbench')) {
      return '/workbench'
    }
    return undefined
  })
  // 工作台入口与服务端权限分离，账号页仍沿用原有个人令牌和密码策略。
  const defaultEntryPath = computed(() => runtime.initialized.value
    ? tenantNavigation.value[0]?.path ?? firstMenuPath.value
    : undefined)
  const isTenantWorkspace = computed(() => (
    runtime.initialized.value && hasCloudTenantEntry() && !runtime.hasResponeMenu.value && !userStore.isSubAccount
  ))
  const hasNoAccessibleMenu = computed(() => runtime.initialized.value && !defaultEntryPath.value)
  const isProjectAccountHome = computed(() => hasNoAccessibleMenu.value && hasProjectAccountEntry())

  let menuRequestId = 0
  let menuRequestController: AbortController | undefined
  // 首屏挂载前 loading 已为 true。以实际发出的菜单请求区分尚未加载、项目和指定应用。
  const requestedScope = ref<MenuApplicationScope>()

  const requestMenus = (
    hasTerms: boolean = true,
    applicationScope?: MenuApplicationScope,
    signal?: AbortSignal,
    moduleAppId?: string,
  ) => {
    const target = moduleAppId !== undefined || applicationScope !== undefined
      ? {
          moduleAppId: normalizeModuleAppId(moduleAppId) || undefined,
          applicationScope: moduleAppId ? false as MenuApplicationScope : applicationScope,
        }
      : resolveRequestedMenuTarget({})
    const resolvedScope = target.moduleAppId
      ? undefined
      : resolveMenuApplicationScope(target.applicationScope)
    const params = {
      paging: false,
      terms: hasTerms ? buildOwnMenuQueryTerms(resolvedScope, target.moduleAppId) : [],
      sorts: [{ name: 'sortIndex', order: 'asc' }],
    }
    const headerScope: MenuApplicationScope = target.moduleAppId ? false : (target.applicationScope ?? false)
    return signal
      ? getOwnMenuThree(params, headerScope, { signal })
      : getOwnMenuThree(params, headerScope)
  }

  const queryMenus = async (
    value?: QueryMenusInput,
    conditions?: MenuFilterConditions,
    hasTerms?: boolean
  ) => {
    menuRequestController?.abort()
    const controller = typeof AbortController === 'function' ? new AbortController() : undefined
    menuRequestController = controller
    const requestId = ++menuRequestId
    const queryOptions = resolveQueryMenusOptions(value, conditions)
    const shouldCommit = () => requestId === menuRequestId && (!queryOptions.shouldApply || queryOptions.shouldApply())
    const requestedTarget = resolveRequestedMenuTarget(queryOptions)
    const resolvedModuleAppId = requestedTarget.moduleAppId
    const resolvedApplicationScope = resolvedModuleAppId
      ? undefined
      : resolveMenuApplicationScope(requestedTarget.applicationScope)
    const filterApplicationScope = resolvedModuleAppId || resolvedApplicationScope
    const previousRequestedScope = requestedScope.value
    let committed = false
    let treeReceived = false
    const restoreAbortedState = (restoreScope = false) => {
      if (requestId !== menuRequestId) return
      if (restoreScope || (queryOptions.shouldApply && !queryOptions.shouldApply())) {
        requestedScope.value = previousRequestedScope
      }
      runtime.loading.value = false
    }

    requestedScope.value = filterApplicationScope || false
    runtime.loading.value = true
    try {
      const resp = await requestMenus(
        hasTerms ?? true,
        resolvedModuleAppId ? false : (resolvedApplicationScope || false),
        controller?.signal,
        resolvedModuleAppId,
      )

      // An older response or aborted switch must never replace the routes and permissions of the active application.
      if (!shouldCommit()) {
        restoreAbortedState(true)
        return { applied: false }
      }

      const menuResult = readOwnMenuTree(resp) as MenuItem[]
      treeReceived = true
      const moduleCatalog = getModulesMenu()
      const annotatedMenuResult = annotateBusinessAppCodeFromCatalog<MenuItem>(menuResult, moduleCatalog)
      let scopedMenuResult: MenuItem[] = annotatedMenuResult
      let nextStandaloneMenus: StandaloneBusinessAppMenuMap = {}
      if (resolvedModuleAppId) {
        scopedMenuResult = extractBusinessAppSubtree<MenuItem>(annotatedMenuResult, resolvedModuleAppId)
      } else if (!resolvedApplicationScope) {
        const split = splitStandaloneBusinessAppMenus<MenuItem>(annotatedMenuResult)
        scopedMenuResult = split.inlineMenus
        nextStandaloneMenus = split.standaloneMenusByApp
      }
      const hasResponseMenu = scopedMenuResult.length > 0 || hasStandaloneMenuEntries(nextStandaloneMenus)
      // Module filters run before route generation so filtered menus never enter routes or permissions.
      const filteredMenuResult = await applyModuleMenuFilters(scopedMenuResult, {
        applicationScope: filterApplicationScope,
        conditions: queryOptions.conditions,
      })
      if (!shouldCommit()) {
        restoreAbortedState(true)
        return { applied: false }
      }

      const targetedMenus = reconcileAuthorizedMenuLayout(filteredMenuResult, moduleCatalog)
      targetedMenus.issues.forEach((issue) => {
        console.warn(
          `[Menu Route Target] Keep "${issue.sourceCode}" in place: ${issue.type} "${issue.target}".`,
        )
      })

      prepareMicroApplicationMenus(targetedMenus.menus, app)
      pendingStandaloneBusinessAppMenus = nextStandaloneMenus

      const context = await runtime.createRoutes(
        targetedMenus.menus,
        shouldCommit,
        hasResponseMenu,
        () => {
          committed = true
          tenantMenuFailed.value = false
          standaloneBusinessAppMenus.value = JSON.parse(JSON.stringify(nextStandaloneMenus))
          runtime.menuResultCache.value = JSON.parse(JSON.stringify(targetedMenus.menus))
          runtime.loading.value = false
          queryOptions.onCommitted?.(firstMenuPath.value)
        },
        queryOptions.beforeCommit,
      )
      if (!context) {
        restoreAbortedState(true)
        return { applied: false }
      }

      return {
        applied: true,
        firstMenuPath: firstMenuPath.value,
      }
    } catch (error) {
      // 已被 init() 或更新的入口菜单请求取代时，静默吞掉旧请求的迟到异常，避免把新应用重定向到 403。
      if (requestId !== menuRequestId) {
        return { applied: false }
      }
      // 初次加载失败只开放已登录工作台，不从失败响应生成路由或按钮权限。
      if (!treeReceived && !runtime.initialized.value && tenantNavigation.value.length && shouldCommit()
        && userStore.userInfo?.id && userStore.isCurrentSession() && !controller?.signal.aborted && !filterApplicationScope) {
        const fallback = await runtime.createRoutes([], shouldCommit, false, () => {
          tenantMenuFailed.value = true
          runtime.loading.value = false
        })
        if (fallback) return { applied: true, firstMenuPath: undefined }
      }
      restoreAbortedState(!committed)
      throw error
    } finally {
      if (menuRequestController === controller) menuRequestController = undefined
    }
  }

  const hasOwnerMenu = (owner: string) => {
    return runtime.menuResultCache.value.some((item) => item.owner === owner)
  }

  const getOwnerMenu = (owner: string) => {
    return runtime.menuResultCache.value.find((item) => item.owner === owner)
  }

  /**
   * 按需探测当前账号在项目平台（owner='iot'）下是否具备指定菜单权限。
   * 仅用于在独立模块应用 403 页面等场景门控回跳入口，不改动当前标签页菜单状态。
   */
  const hasProjectMenuAccess = async (
    code: string,
    requestConfig?: { signal?: AbortSignal },
  ): Promise<boolean> => {
    if (!code) return false
    if (getApplicationRuntimeEntry().type !== 'application') {
      return runtime.hasMenu(code)
    }
    const response = await getOwnMenuThree(
      {
        paging: false,
        terms: [{ column: 'owner', value: 'iot' }],
        sorts: [{ name: 'sortIndex', order: 'asc' }],
      },
      false,
      requestConfig,
    )
    const rawMenusResult = readOwnMenuTree(response)
    const annotated = annotateBusinessAppCodeFromCatalog(rawMenusResult, getModulesMenu())
    const { inlineMenus: menus } = splitStandaloneBusinessAppMenus(annotated)
    const walk = (nodes: any[]): boolean => nodes.some((node) => {
      if (!node || typeof node !== 'object') return false
      if (node.code === code) return true
      return Array.isArray(node.children) && walk(node.children)
    })
    return walk(menus)
  }

  const init = () => {
    // Logout or same-document app switch aborts and invalidates in-flight menu requests.
    menuRequestController?.abort()
    menuRequestController = undefined
    menuRequestId += 1
    requestedScope.value = undefined
    pendingStandaloneBusinessAppMenus = {}
    standaloneBusinessAppMenus.value = {}
    tenantMenuFailed.value = false
    recentTenantPaths.value = []
    runtime.init()
  }

  const menuSourceTexts = computed(() => getMenuSourceTexts(
    runtime.siderMenus.value, builtInLanguage(i18n.global.locale.value) ?? DEFAULT_LANGUAGE,
  ))
  const isMenuSourceText = (text: string) => menuSourceTexts.value.has(text)

  /** 保留路由的异步结果，调用方可处理页面加载失败或导航取消。 */
  const jumpPage = (
    name: string,
    options?: OptionsType,
  ) => {
    const menuItem = runtime.getMenu(name)

    if (menuItem) {
      return runtime.routerPush(menuItem.routeName || name, options)
    } else {
      onlyMessage($t('Home.index.010851-10'), 'warning')
      console.warn(`没有找到对应的页面: ${name}`)
    }
  }

  return {
    menu: runtime.menu,
    siderMenus: runtime.siderMenus,
    isMenuSourceText,
    menusMap: runtime.menusMap,
    loading: runtime.loading,
    requestedScope,
    initialized: runtime.initialized,
    firstMenuPath,
    defaultEntryPath,
    isTenantWorkspace,
    tenantNavigation,
    tenantMenuFailed,
    recentTenantPaths,
    hasNoAccessibleMenu,
    isProjectAccountHome,
    menuResultCache: runtime.menuResultCache,
    standaloneBusinessAppMenus,
    hasResponeMenu: runtime.hasResponeMenu,
    hasRouteMenu: runtime.hasRouteMenu,
    hasMenu: runtime.hasMenu,
    hasProjectMenuAccess,
    hasOwnerMenu,
    getOwnerMenu,
    jumpPage,
    routerPush: runtime.routerPush,
    queryMenus,
    getMenu: runtime.getMenu,
    createRoutes: runtime.createRoutes,
    init,
      rawMenus,
      projectId,
    requestMenus
  }
})
