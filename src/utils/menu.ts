import type { RouteMeta } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { isSubApp, OpenMicroApp, USER_CENTER_MENU_CODE } from '@jetlinks-web-core/utils/consts'
import { handleMeta, isRoutePlaceholderMenu, getMenuAliasCodes } from './menuMeta'
import { findMatchingSiblingMenuIndex, normalizeMenuId, resolveMenuComparableUrl } from './menuIdentity'
import { getMenuLocaleText, retainMenuSourceLabels } from './menuLocale'
export { handleAuthMenu } from './menuMeta'
export { routerFallback } from './navigation'
import type { MenuItem } from '@jetlinks-web-core/types/module'

type BreadcrumbType = {
  name: string
  breadcrumbName: string
  path: string
}

type ParentType = {
  code: string
  title: string
  breadcrumb?: BreadcrumbType[] | any[]
}

type MenuMapValue = {
  path: string
  title: string
  routeName?: string
}

type MenuRouteDraft = Omit<Partial<RouteRecordRaw>, 'children'> & {
  children?: MenuItem[] | RouteRecordRaw[]
}

export const basicMenuLayout = () => import('../layout/BasicLayoutPage.vue')
const blankMenuLayout = () => import('../layout/BlankLayoutPage.vue')

/** 纯布局（含一级页面的父壳）可以承载子路由，但本身不是可打开的首页。 */
export const hasMenuPageComponent = (route: RouteRecordRaw) => (
  !!route.component && route.component !== basicMenuLayout && route.component !== blankMenuLayout
)

/**
 * 第三方嵌入式菜单（`owner !== 'app'` 且携带 `appId`）通过 `Iframe.vue` 按 `/${appId}${url}` 托管；
 * 行业模块应用菜单（`owner === 'app'` 且携带固定 `appId`）属于本地路由，保留原始 `url`、`code` 与本地组件解析。
 */
export const isExternalIframeMenu = (item: Pick<MenuItem, 'appId' | 'owner'>) => (
  Boolean(item.appId) && item.owner !== 'app'
)

export const handleRoute = (
  item: MenuItem,
  parent?: ParentType,
  resolvedName?: string,
): Partial<RouteRecordRaw> => {
  const isApp = isExternalIframeMenu(item)
  const meta = handleMeta(item, isApp)
  const appUrl = `/${item.appId}${item.url}`

  // 面包屑处理
  const breadcrumb: Array<BreadcrumbType> = []
  if (parent?.breadcrumb) {
    breadcrumb.push(...parent.breadcrumb)
  }
  breadcrumb.push({ name: item.code, breadcrumbName: meta.title as string, path: isApp ? appUrl : item.url })

  return {
    path: isApp ? appUrl : item.url,
    name: resolvedName || (isApp ? appUrl : (meta as Record<string, any>)?.routeName || item.options?.routeName || item.code),
    meta: {
      ...meta,
      breadcrumb
    }
  }
}

const mergeMenusByCode = (data: MenuItem[] = []): MenuItem[] => {
  const result: MenuItem[] = []

  data.forEach((item) => {
    const children = mergeMenusByCode(item.children || [])
    const menu = {
      ...item,
      children: children.length ? children : undefined,
    }
    const code = typeof menu.code === 'string' ? menu.code : ''

    if (!code) {
      result.push(menu)
      return
    }

    const existingIndex = findMatchingSiblingMenuIndex(
      result,
      menu,
      candidate => candidate,
      () => true,
      { includeExternalAppPrefix: true },
    )
    if (existingIndex < 0) {
      result.push(menu)
      return
    }
    const existing = result[existingIndex]

    // Duplicate menu groups from different sources share one route; merge their children before route generation.
    const mergedChildren = mergeMenusByCode([
      ...(existing.children || []),
      ...(menu.children || []),
    ])
    // 隐藏副本不能遮住同一路由的可见授权入口；按钮沿用所选定义，不跨副本合并。
    if (handleMeta(existing, isExternalIframeMenu(existing)).hideInMenu && !handleMeta(menu, isExternalIframeMenu(menu)).hideInMenu) {
      Object.assign(existing, menu)
    }
    existing.children = mergedChildren.length ? mergedChildren : undefined
  })

  return result
}

const getBaseRouteName = (item: MenuItem): string => {
  const isApp = isExternalIframeMenu(item)
  const meta = handleMeta(item, isApp)
  if (isApp) return `/${item.appId}${item.url}`
  const explicit = (meta as Record<string, any>)?.routeName || item.options?.routeName || item.code
  return typeof explicit === 'string' ? explicit : ''
}

/**
 *
 * @param menuData 服务端菜单数据
 * @param extraMenus 额外菜单数据，比如详情页，新增页
 * @param components 扫描出来的页面
 * @param level
 */
export const handleMenus = (
  menuData: MenuItem[],
  extraMenus: any,
  components: Record<string, any>,
  level: number = 1
) => {
  const filterMenuCode = [USER_CENTER_MENU_CODE]
  const menuMap = new Map<string, MenuMapValue>() //
  const authButtons: Record<string, string[]> = {}
  let menuRoutes: RouteRecordRaw[] = []
  let menus: Partial<RouteRecordRaw>[] = []
  const mergedMenuData = mergeMenusByCode(menuData)

  // 权限树按可见性分层：存在可见授权节点时仅合并可见节点按钮，阻断隐藏副本按钮泄漏；全部隐藏时保留隐藏路由域按钮。
  const visibleAuthButtons: Record<string, string[]> = {}
  const hiddenAuthButtons: Record<string, string[]> = {}
  const visibleAuthCodes = new Set<string>()
  const collectAuthButtons = (items: MenuItem[] = [], ancestorHidden = false) => {
    for (const item of items) {
      const isHidden = ancestorHidden || handleMeta(item, isExternalIframeMenu(item)).hideInMenu === true
      if (item.code && Array.isArray(item.buttons)) {
        const buttonIds = item.buttons.map(button => button.id)
        if (isHidden) {
          hiddenAuthButtons[item.code] = hiddenAuthButtons[item.code]
            ? [...new Set([...hiddenAuthButtons[item.code], ...buttonIds])]
            : buttonIds
        } else {
          visibleAuthCodes.add(item.code)
          visibleAuthButtons[item.code] = visibleAuthButtons[item.code]
            ? [...new Set([...visibleAuthButtons[item.code], ...buttonIds])]
            : buttonIds
        }
      }
      if (item.children?.length) {
        collectAuthButtons(item.children, isHidden)
      }
    }
  }
  collectAuthButtons(mergedMenuData)
  for (const [code, buttons] of Object.entries(hiddenAuthButtons)) {
    if (!visibleAuthCodes.has(code)) {
      authButtons[code] = buttons
    }
  }
  for (const [code, buttons] of Object.entries(visibleAuthButtons)) {
    authButtons[code] = buttons
  }

  // 统一为同码不同路由的叶子消歧，保证 Vue Router 4 注册名与侧栏路由名一一对应且不相互覆盖。
  const usedRouteNames = new Set<string>()
  const resolvedRouteNames = new Map<MenuItem, string>()
  const claimUniqueRouteName = (preferred: string, item: MenuItem): string => {
    if (preferred && !usedRouteNames.has(preferred)) {
      usedRouteNames.add(preferred)
      return preferred
    }
    const id = normalizeMenuId(item.id)
    if (id && !usedRouteNames.has(id)) {
      usedRouteNames.add(id)
      return id
    }
    const normalizedUrl = resolveMenuComparableUrl(item, true)
    const fallbackBase = preferred && normalizedUrl
      ? `${preferred}:${normalizedUrl}`
      : (preferred || normalizedUrl || 'menu-route')
    let candidate = fallbackBase
    let suffix = 2
    while (usedRouteNames.has(candidate)) {
      candidate = `${fallbackBase}#${suffix++}`
    }
    usedRouteNames.add(candidate)
    return candidate
  }
  const collectRouteNames = (items: MenuItem[] = []) => {
    for (const item of items) {
      if (filterMenuCode.includes(item.code)) continue
      const baseName = getBaseRouteName(item)
      if (!isRoutePlaceholderMenu(item)) {
        resolvedRouteNames.set(item, claimUniqueRouteName(baseName, item))
      } else {
        resolvedRouteNames.set(item, baseName)
      }
      if (item.children?.length) {
        collectRouteNames(item.children)
      }
    }
  }
  collectRouteNames(mergedMenuData)

  /**
   * 过滤不需要生成路由的菜单数据
   * @param data
   */
  const filterMenuData = (data: MenuItem[] = []) => {
    return data.filter((item) => !filterMenuCode.includes(item.code))
  }

  // 唯一菜单 code 与复用页面的 componentCode 是两个维度，组件解析和一级布局使用同一规则。
  const getRegisteredComponent = (record: MenuItem) => {
    const meta = handleMeta(record, isExternalIframeMenu(record))
    return components[(meta.componentCode as string) || record.code]
  }

  const findComponent = (record: MenuItem, level: number) => {
    const isApp = isExternalIframeMenu(record)
    const meta = handleMeta(record, isApp)
    const myComponents = getRegisteredComponent(record)

    if (record.component) {
      return record.component
    }

    if (!record.children?.length) {
      if (meta?.appName && meta?.appUrl && OpenMicroApp) {
        return () => import('../views/mirco/SubAppRedirect/base.vue')
      }

      if (isApp) {
        return () => import('../layout/Iframe.vue')
      }
    }

    if (myComponents) {
      return () => myComponents()
    }

    if (level === 1) {
      return basicMenuLayout
    }

    if (level === 2) {
      return blankMenuLayout
    }

    return undefined
  }

  const getExtraChildren = (item: MenuItem) => {
    const menu = extraMenus[item.code]

    if (!menu) return

    const routes = Array.isArray(menu) ? menu : menu.children

    return routes?.map((e: any) => {
      const meta: RouteMeta = {
        ...(e.options?.meta || {}),
        ...(e.meta || {}),
        title: getMenuLocaleText(e),
        hideInMenu: true,
        options: {
          ...(e.options?.meta?.options || {}),
          ...(e.meta?.options || {}),
          show: false
        }
      }
      return {
        ...e,
        code: `${item.code}/${e.code}`,
        url: `${item.url}${e.url}`,
        meta
      }
    })
  }

  function loop(data: MenuItem[], level: number = 1, parent?: ParentType): RouteRecordRaw[] {
    // 占位菜单只参与侧栏展示，不能注册动态路由，避免直链进入未实现页面。
    const _menu = filterMenuData(data).filter((item) => !isRoutePlaceholderMenu(item))
    const _routes = []

    for (let i = _menu.length; i > 0; i--) {
      const item = _menu[i - 1]

      const resolvedName = resolvedRouteNames.get(item) ?? claimUniqueRouteName(getBaseRouteName(item), item)
      const _route: MenuRouteDraft = handleRoute(item, parent, resolvedName)
      const myComponent = findComponent(item, level)

      const menuInfo = {
        path: _route.path!,
        title: _route.meta?.title as string,
        routeName: _route.name as string
      }
      const aliasCodes = new Set([
        ...getMenuAliasCodes(item, _route.meta as RouteMeta),
        ...(typeof _route.name === 'string' && _route.name ? [_route.name] : []),
      ])
      aliasCodes.forEach(code => {
        menuMap.set(code, menuInfo)
      })
      _route.component = myComponent

      if (level === 1 && getRegisteredComponent(item)) {
        // 1级菜单，并且是页面
        // 为1级菜单添加父级路由
        _route.name = claimUniqueRouteName(`${resolvedName || item.code}-parent`, item)
        _route.path = `${item.url}/parent`
        _route.component = basicMenuLayout
        _route.children = [item]
        _route.meta = {}
      } else {
        const extraRoute = getExtraChildren(item) || []
        if (extraRoute?.length) {
          const result = loop(extraRoute, level + 1, {
            code: item.code,
            title: _route.meta?.title as string,
            breadcrumb: _route.meta?.breadcrumb as BreadcrumbType[]
          })
          _routes.push(...result)
        }
        _route.children = item.children
      }

      if (_route.children && _route.children.length) {
        _route.children = loop(_route.children as MenuItem[], level + 1, {
          code: item.code,
          title: _route.meta?.title as string,
          breadcrumb: _route.meta?.breadcrumb as BreadcrumbType[]
        })
      }

      const routeChildren = (_route.children || []) as RouteRecordRaw[]
      const showChildren = routeChildren.filter((item) => !item.meta?.hideInMenu)

      if (showChildren.length) {
        _route.redirect = showChildren[0].path.replace('/:page*', '')
      }

      const itemMeta = handleMeta(item, isExternalIframeMenu(item))

      if (itemMeta?.appName && itemMeta?.appUrl) {
        _route.path = `${item.url}/:page*`
      }

      _routes.unshift(_route as RouteRecordRaw)
    }
    return _routes
  }

  function siderLoop(data: MenuItem[]) {
    // 隐藏节点不进入侧栏树；路由和按钮权限仍由完整菜单树生成。
    const _menu = filterMenuData(data).filter((item) => !handleMeta(item, isExternalIframeMenu(item)).hideInMenu)

    if (_menu && _menu.length) {
      return _menu.map((item) => {
        const _route = handleRoute(item, undefined, resolvedRouteNames.get(item))
        _route.meta = retainMenuSourceLabels(_route.meta, item)
        _route.children = isRoutePlaceholderMenu(item) ? [] : siderLoop(item.children || [])
        return _route as RouteRecordRaw
      })
    }
    return []
  }

  menus = siderLoop(mergedMenuData)

  menuRoutes = loop(mergedMenuData, level)

  return {
    menuMap,
    menus,
    menuRoutes,
    authButtons
  }
}
