import proMenu from './baseMenu'
import { getModulesMenu } from '@jetlinks-web-core/utils/modules'
import { APP_MENU_OWNER, BASE_MENU_OWNER, normalizeMenuAppId, type MenuItem } from '../Menu/utils'

/** 同归属（且 owner='app' 时同 appId）的菜单可以补充字段和子节点，子菜单省略归属或 appId 时继承父级。 */
export const mergeTrees = (
  tree1: MenuItem[],
  tree2: MenuItem[],
  inheritedOwner = BASE_MENU_OWNER,
  inheritedAppId = '',
): MenuItem[] => {
  const menus = new Map<string, MenuItem>()
  for (const { children, ...menu } of [...tree1, ...tree2]) {
    const owner = menu.owner || inheritedOwner
    const appId = owner === APP_MENU_OWNER
      ? (normalizeMenuAppId(menu.appId) || inheritedAppId)
      : ''
    const key = JSON.stringify([owner, appId, menu.code])
    const previous = menus.get(key)
    const mergedChildren = mergeTrees(previous?.children || [], children || [], owner, appId)
    menus.set(key, {
      ...previous,
      ...menu,
      owner,
      ...(appId ? { appId } : {}),
      children: mergedChildren.length ? mergedChildren : undefined,
    })
  }
  return [...menus.values()]
}

export const handleMenuOptions = (menus: any[], p: { id: string, name: string}): any[] => menus.map(item => ({
  ...item,
  children: item.children ? handleMenuOptions(item.children, p) : undefined,
  options: { appName: p.id || p.name, ...item.options }
}))

const BaseMenuFn = (defaultOwner?: string) => mergeTrees(proMenu, getModulesMenu(), defaultOwner)

export default BaseMenuFn
