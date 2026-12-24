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
import { getProjectIdFromLocation, isCloudTenantRuntime } from '@jetlinks-web-core/utils/project-runtime'
import {
  resolveMenuApplicationScope,
  type MenuApplicationScope,
} from '@jetlinks-web-core/utils/application-scope'
import type { MenuFilterConditions } from '@jetlinks-web-core/types/module'
import { createMenuStoreRuntime } from './menuRuntime'
import { applyModuleMenuFilters } from './menuFilters'
import { reconcileAuthorizedMenuLayout } from '../utils/module-menu-layout'
import { getModulesMenu } from '../utils/modules'
import {
  getCoreRouteOverrideMenus,
  getFirstMenuPath,
  prepareMicroApplicationMenus,
  reuseWorkbenchRoute,
} from './menuHelpers'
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
  conditions?: MenuFilterConditions
}

type QueryMenusInput = MenuApplicationScope | QueryMenusOptions

const $t = i18n.global.t

// componentCode 定位复用页面（如发布菜单），不能当作废弃的权限别名删除。
const LEGACY_PROJECT_MENU_OPTION_KEYS = ['authCode', 'authCodes']

const getDefaultOwnParams = (applicationScope: MenuApplicationScope): any[] => {
  const termsItems: Record<string, any> = {
    column: 'owner',
    value: OWNER_KEY
  }
  if (applicationScope) { // 显式目标决定菜单 owner，切回项目的预检不能沿用当前应用。
    termsItems.value = 'app'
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

const resolveRequestedApplicationScope = (applicationScope: MenuApplicationScope) => (
  applicationScope === undefined ? getApplicationRuntimeEntry().applicationId || false : applicationScope
)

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
  const rawMenus = ref<ProjectMenuItem[]>([])
  const projectId = ref()
  const hasCloudTenantEntry = () => isCloudTenantRuntime() && router.hasRoute('saas-tenant-root')

  const runtime = createMenuStoreRuntime({
    getAsyncRoutes: getGlobModules,
    resolveExtraMenus: () => getExtraRouters(),
    prepareMenus: prepareRuntimeMenus,
    registerRoute: registerMenuRoute,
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
        // 仅 SaaS 租户端在服务端确认空树时展示默认导航，不能把过滤后为空的授权树当作空响应。
        if (!context.hasResponseMenu) {
          const workspace = getCoreRouteOverrideMenus({ hasResponeMenu: false })
            .find(route => route.name === 'saas-console')
          context.menus = workspace?.children ?? []
        }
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
          // 独立构建可能没有提供工作台的模块，此时仍落到首个可访问页面。
          const isProject = getApplicationRuntimeEntry().type === 'project'
          const workbench = context.menuRoutes.find(route => route.name === 'workbench-group')
          const workbenchPath = workbench ? getFirstMenuPath([workbench])
            : router.hasRoute('project/Workbench') ? '/workbench' : undefined
          const defaultRootRedirect: RouteRecordRedirectOption = firstPath
            ? (isProject && workbenchPath ? workbenchPath : firstPath)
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

  const firstMenuPath = computed(() => getFirstMenuPath(
    runtime.menu.value,
    hasCloudTenantEntry()
      ? path => router.resolve(path).meta.runtimeScope === 'tenant'
      : undefined,
  ))
  // 保持 firstMenuPath 只表示业务菜单，避免项目和应用切换误用租户默认入口。
  // 仅 SaaS 租户端在空响应时回退租户默认首页；私有化与运行时严格遵循服务端菜单树。
  const defaultEntryPath = computed(() => {
    if (!runtime.initialized.value) return
    if (hasCloudTenantEntry()) {
      return runtime.hasResponeMenu.value
        ? firstMenuPath.value
        : runtime.siderMenus.value[0]?.path
    }
    return firstMenuPath.value
  })
  // 只有云端菜单已加载且服务端返回空树时，才使用租户工作台的账号入口。
  const isTenantWorkspace = computed(() => runtime.initialized.value && hasCloudTenantEntry() && !runtime.hasResponeMenu.value)
  const hasNoAccessibleMenu = computed(() => runtime.initialized.value && !defaultEntryPath.value)

  let menuRequestId = 0
  // 首屏挂载前 loading 已为 true。以实际发出的菜单请求区分尚未加载、项目和指定应用。
  const requestedScope = ref<MenuApplicationScope>()

  const requestMenus = (
    hasTerms: boolean = true,
    applicationScope: MenuApplicationScope = getApplicationRuntimeEntry().applicationId || false,
  ) => {
    return getOwnMenuThree({
      paging: false,
      terms: hasTerms ? getDefaultOwnParams(resolveMenuApplicationScope(applicationScope)) : [],
      sorts: [{ name: 'sortIndex', order: 'asc' }],
    }, applicationScope)
  }

  const queryMenus = async (
    value?: QueryMenusInput,
    conditions?: MenuFilterConditions,
    hasTerms?: boolean
  ) => {
    const requestId = ++menuRequestId
    const queryOptions = resolveQueryMenusOptions(value, conditions)
    const requestedApplicationScope = resolveRequestedApplicationScope(queryOptions.applicationScope)
    const resolvedApplicationScope = resolveMenuApplicationScope(requestedApplicationScope)

    requestedScope.value = resolvedApplicationScope || false
    runtime.loading.value = true
    try {
      const resp = await requestMenus(hasTerms ?? true, resolvedApplicationScope || false)

      // An older response must never replace the routes and permissions of the latest application.
      if (requestId !== menuRequestId) return { applied: false }

      const menuResult = readOwnMenuTree(resp)
      const hasResponseMenu = menuResult.length > 0
      // Module filters run before route generation so filtered menus never enter routes or permissions.
      const filteredMenuResult = await applyModuleMenuFilters(menuResult, {
        applicationScope: resolvedApplicationScope,
        conditions: queryOptions.conditions,
      })
      if (requestId !== menuRequestId) return { applied: false }

      const targetedMenus = reconcileAuthorizedMenuLayout(filteredMenuResult, getModulesMenu())
      targetedMenus.issues.forEach((issue) => {
        console.warn(
          `[Menu Route Target] Keep "${issue.sourceCode}" in place: ${issue.type} "${issue.target}".`,
        )
      })

      prepareMicroApplicationMenus(targetedMenus.menus, app)

      const context = await runtime.createRoutes(
        targetedMenus.menus,
        () => requestId === menuRequestId,
        hasResponseMenu,
      )
      if (!context) return { applied: false }

      runtime.menuResultCache.value = JSON.parse(JSON.stringify(targetedMenus.menus))
      runtime.loading.value = false
      return {
        applied: true,
        firstMenuPath: firstMenuPath.value,
      }
    } catch (error) {
      if (requestId === menuRequestId) runtime.loading.value = false
      throw error
    }
  }

  const hasOwnerMenu = (owner: string) => {
    return runtime.menuResultCache.value.some((item) => item.owner === owner)
  }

  const getOwnerMenu = (owner: string) => {
    return runtime.menuResultCache.value.find((item) => item.owner === owner)
  }

  const init = () => {
    // Logout invalidates in-flight responses so the previous account cannot repopulate this store.
    menuRequestId += 1
    requestedScope.value = undefined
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
    hasNoAccessibleMenu,
    menuResultCache: runtime.menuResultCache,
    hasResponeMenu: runtime.hasResponeMenu,
    hasRouteMenu: runtime.hasRouteMenu,
    hasMenu: runtime.hasMenu,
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
