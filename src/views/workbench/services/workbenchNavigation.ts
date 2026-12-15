import router from '@jetlinks-web-core/router'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import type { WorkbenchMenuTarget } from '../types'

interface GrantedMenuNode {
  code?: string
  children?: GrantedMenuNode[]
}

/** 收集当前账号已授权的全部菜单编码。 */
export const collectGrantedMenuCodes = (): ReadonlySet<string> => {
  const menuStore = useMenuStore()
  const codes = new Set<string>()
  const walk = (nodes: readonly GrantedMenuNode[]) => {
    for (const node of nodes) {
      if (node.code) codes.add(node.code)
      if (Array.isArray(node.children) && node.children.length) {
        walk(node.children)
      }
    }
  }
  if (menuStore.initialized && !menuStore.loading) {
    walk(menuStore.menuResultCache as GrantedMenuNode[])
  }
  return codes
}

/** 查找目标配置中当前账号可访问的第一个菜单编码。 */
export const resolveAccessibleMenuCode = (
  target: WorkbenchMenuTarget,
  grantedCodes?: ReadonlySet<string>,
): string | null => {
  const menuStore = useMenuStore()
  const codes = grantedCodes ?? collectGrantedMenuCodes()
  for (const code of target.menus) {
    if (codes.has(code) && menuStore.getMenu(code)) {
      return code
    }
  }
  for (const code of target.menus) {
    if (menuStore.getMenu(code)) {
      return code
    }
  }
  return null
}

/** 判断目标页面在当前账号下是否可跳转。 */
export const canNavigateWorkbenchTarget = (
  target: WorkbenchMenuTarget,
  grantedCodes?: ReadonlySet<string>,
): boolean => Boolean(resolveAccessibleMenuCode(target, grantedCodes) || target.fallbackPath)

/** 按菜单编码优先跳转到授权页面，兼容 query / params 与兜底路径。 */
export const navigateWorkbenchTarget = (
  target: WorkbenchMenuTarget,
  extraQuery?: Record<string, string>,
): boolean => {
  const menuStore = useMenuStore()
  const menuCode = resolveAccessibleMenuCode(target)
  const mergedQuery = {
    ...(target.query || {}),
    ...(extraQuery || {}),
  }
  const hasQuery = Object.keys(mergedQuery).length > 0

  if (menuCode) {
    menuStore.jumpPage(menuCode, {
      ...(hasQuery ? { query: mergedQuery } : {}),
      ...(target.params ? { params: target.params } : {}),
    })
    return true
  }

  if (target.fallbackPath) {
    void router.push({
      path: target.fallbackPath,
      ...(hasQuery ? { query: mergedQuery } : {}),
    })
    return true
  }

  return false
}

/** 跳转到设备或边缘节点详情页。 */
export const navigateWorkbenchDeviceDetail = (deviceId: string, isEdgeGateway: boolean): boolean => {
  const menuStore = useMenuStore()
  const candidates = isEdgeGateway
    ? ['edge/Device/Detail', 'device/Instance/Detail']
    : ['device/Instance/Detail']

  for (const code of candidates) {
    if (menuStore.getMenu(code)) {
      menuStore.jumpPage(code, { params: { id: deviceId } })
      return true
    }
  }
  return navigateWorkbenchTarget({ menus: ['iot-user-device-list', 'iot-user/device/list'] })
}
