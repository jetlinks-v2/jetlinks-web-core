import proMenu from './baseMenu';
import {getModulesMenu} from '@jetlinks-web-core/utils/modules'
import { OWNER_KEY } from '@jetlinks-web-core/utils/consts'
import type { MenuItem } from '@jetlinks-web-core/types/module'

type InitMenu = Omit<MenuItem, 'children'> & { children?: InitMenu[] | null }

/**
 * 合并菜单数据
 * @param tree1 基础菜单数据
 * @param tree2 云端菜单数据
 * @param inheritedOwner 未声明归属时继承的菜单 owner
 * @returns 合并后的菜单数据
 */
export const mergeTrees = (tree1: InitMenu[], tree2: InitMenu[], inheritedOwner: string = OWNER_KEY || 'iot'): InitMenu[] => {
  const map = new Map<string, InitMenu>()

  for (const node of [...tree1, ...tree2]) {
    const owner = node.owner || inheritedOwner
    const key = JSON.stringify([owner, node.code])
    const existing = map.get(key)
    const children = mergeTrees(existing?.children || [], node.children || [], owner)
    map.set(key, { ...existing, ...node, owner, children: children.length ? children : null })
  }

  return Array.from(map.values())
}

export const handleMenuOptions = (menus: any[], p: { id: string, name: string}): any[] => menus.map(item => ({
  ...item,
  children: item.children ? handleMenuOptions(item.children, p) : undefined,
  options: { appName: p.id || p.name, ...item.options }
}))

const BaseMenuFn = () => {
  const modules = getModulesMenu()
  let baseModuleMenu: any = [...proMenu]
  baseModuleMenu = mergeTrees(baseModuleMenu, modules)
  console.log(baseModuleMenu)
  return baseModuleMenu
}

export default BaseMenuFn
