import type { RouteRecordRaw } from 'vue-router'
import { getBaseApi, modules } from '@jetlinks-web-core/utils'
import { basicMenuLayout, hasMenuPageComponent } from '@jetlinks-web-core/utils/menu'
import type { RouteHideInMenuContext } from '@jetlinks-web-core/router/types'

type MicroApplicationRegistry = {
  appList: unknown[]
  findAppById: (appId: string) => { path?: string } | undefined
}

const shouldShowOverrideRoute = (
  route: RouteRecordRaw,
  context?: RouteHideInMenuContext,
): boolean => {
  const routeMeta = (route.meta || {}) as Record<string, any>

  if (typeof routeMeta.handleHideInMenuFn === 'function') {
    try {
      return routeMeta.handleHideInMenuFn(context) !== true
    } catch (error) {
      console.warn(
        `[Menu Override] Skip dynamic filter for route "${String(route.name)}", fallback to static flag.`,
        error,
      )
    }
  }

  return routeMeta.hideInMenu !== true && routeMeta?.options?.show !== false
}

const transformCoreRouteToMenu = (
  route: RouteRecordRaw,
  context?: RouteHideInMenuContext,
): RouteRecordRaw | null => {
  const routeMeta = (route.meta || {}) as Record<string, any>
  const children = (route.children || [])
    .map(item => transformCoreRouteToMenu(item, context))
    .filter((item): item is RouteRecordRaw => item !== null)

  if (!shouldShowOverrideRoute(route, context)) return null
  if (!routeMeta.title && !children.length) return null

  const menu = { ...route }
  if (menu.children) menu.children = children
  return menu
}

export const getCoreRouteOverrideMenus = (context?: RouteHideInMenuContext) => {
  const overrideMenuMap = new Map<string, RouteRecordRaw>()

  Object.values(modules()).forEach((item: any) => {
    const moduleOverrides = item.default.getCoreRouteOverrides?.() || []
    moduleOverrides.forEach((override: RouteRecordRaw) => {
      const route = transformCoreRouteToMenu(override, context)
      if (!route) {
        overrideMenuMap.delete(override.name as string)
        return
      }
      overrideMenuMap.set(override.name as string, route)
    })
  })

  return [...overrideMenuMap.values()]
}

/** 只替换服务端菜单的一级布局，保留页面、空白层和微应用组件。 */
export const withTenantLayout = (route: RouteRecordRaw, workspace?: RouteRecordRaw['component']): RouteRecordRaw =>
  workspace && route.component === basicMenuLayout ? { ...route, component: workspace } as RouteRecordRaw : route

export const getFirstMenuPath = (
  routes: RouteRecordRaw[],
  isRegisteredPage?: (path: string) => boolean,
) => {
  const findPath = (items: RouteRecordRaw[]): string | undefined => {
    for (const item of items) {
      if (item.path === '/' || item.meta?.hideInMenu || item.meta?.disabled) continue
      const childPath = item.children?.length ? findPath(item.children) : undefined
      if (childPath) return childPath
      // 授权树也能引用模块已注册的页面，此时菜单本身只有布局组件。
      if (!item.redirect && item.path && (hasMenuPageComponent(item)
        || (!item.children?.length && isRegisteredPage?.(item.path)))) {
        return item.path
      }
    }
  }

  return findPath(routes)?.replace('/:page*', '')
}

// 工作台的静态路由还承担未同步菜单时的直达。动态分组只复用它，不能在切换项目时一并卸载。
export function reuseWorkbenchRoute(route: RouteRecordRaw): RouteRecordRaw {
  if (!route.children?.length) return route
  const children = route.children
    .filter(child => child.name !== 'project/Workbench' || child.path !== '/workbench')
    .map(reuseWorkbenchRoute)
  return { ...route, children }
}

export const prepareMicroApplicationMenus = (
  menuResult: any[],
  applicationRegistry: MicroApplicationRegistry,
) => {
  if (!applicationRegistry.appList.length) return

  const visit = (nodes: any[]) => {
    for (const node of nodes || []) {
      if (node.children?.length) visit(node.children)
      if (!node.options?.appName) continue

      const application = applicationRegistry.findAppById(node.options.appName)
      let url = application?.path
      if (url && !url.startsWith('http') && !url.startsWith('/')) url = `/${url}`
      if (url?.startsWith('/')) url = getBaseApi() + url

      const isLocal = import.meta.env.DEV && Object.values(modules()).some(module => {
        const localMenus = (module as any).default.getAsyncRoutesMap()
        return localMenus?.[node.code]
      })

      if (!isLocal) {
        node.meta = {
          appName: node.options.appName,
          appUrl: url,
        }
      }
    }
  }

  visit(menuResult)
}
