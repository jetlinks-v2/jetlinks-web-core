import proMenu from './baseMenu'
import { getModulesMenu } from '@jetlinks-web-core/utils/modules'
import { findMatchingSiblingMenuIndex } from '@jetlinks-web-core/utils/menuIdentity'
import { getMenuBusinessAppCode } from '@jetlinks-web-core/utils/businessAppMenu'
import { APP_MENU_OWNER, BASE_MENU_OWNER, normalizeMenuAppId, type MenuItem } from '../Menu/utils'

/** 同归属（且同业务应用分组、owner='app' 时同 appId）的菜单可以补充字段和子节点，子菜单省略归属或分组时继承父级；同码不同地址/ID 的叶子页独立保留。 */
export const mergeTrees = (
  tree1: MenuItem[],
  tree2: MenuItem[],
  inheritedOwner = BASE_MENU_OWNER,
  inheritedAppId = '',
  inheritedBusinessApp = '',
): MenuItem[] => {
  const menus: Array<{ owner: string; appId: string; businessAppCode: string; item: MenuItem }> = []
  for (const { children, ...menu } of [...tree1, ...tree2]) {
    const owner = menu.owner || inheritedOwner
    const appId = owner === APP_MENU_OWNER
      ? (normalizeMenuAppId(menu.appId) || inheritedAppId)
      : ''
    const businessAppCode = getMenuBusinessAppCode(menu, inheritedBusinessApp)
    const candidate: MenuItem = { ...menu, ...(children?.length ? { children } : {}) }
    const existingIndex = findMatchingSiblingMenuIndex(
      menus,
      candidate,
      entry => entry.item,
      entry => entry.owner === owner && entry.appId === appId && entry.businessAppCode === businessAppCode,
    )
    const previous = existingIndex >= 0 ? menus[existingIndex].item : undefined
    const mergedChildren = mergeTrees(previous?.children || [], children || [], owner, appId, businessAppCode)
    const nextItem: MenuItem = {
      ...previous,
      ...menu,
      owner,
      ...(appId ? { appId } : {}),
      children: mergedChildren.length ? mergedChildren : undefined,
    }
    if (existingIndex >= 0) menus[existingIndex] = { owner, appId, businessAppCode, item: nextItem }
    else menus.push({ owner, appId, businessAppCode, item: nextItem })
  }
  return menus.map(entry => entry.item)
}

export const handleMenuOptions = (menus: any[], p: { id: string, name: string}): any[] => menus.map(item => ({
  ...item,
  children: item.children ? handleMenuOptions(item.children, p) : undefined,
  options: { appName: p.id || p.name, ...item.options }
}))

const BaseMenuFn = (defaultOwner?: string) => mergeTrees(proMenu, getModulesMenu(), defaultOwner)

export default BaseMenuFn
