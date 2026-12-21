import type { RouteLocationNormalized, RouteRecordRaw } from 'vue-router'

/** 只用身份限制管理员专属页面，首页和导航由菜单请求的结果决定。 */
export const platformEntryRedirect = (
  to: Pick<RouteLocationNormalized, 'path'>,
  isPlatformAdmin: boolean,
) => !isPlatformAdmin && /^\/admin(?:\/|$)/i.test(to.path) ? '/404' : undefined

const includesPath = (menus: RouteRecordRaw[], path: string): boolean =>
  menus.some(item => item.path === path || (!!item.children && includesPath(item.children, path)))

/** 旧首页书签跟随当前菜单；显式下发的同路径菜单仍可直达。 */
export const shouldUseDefaultEntry = (
  to: RouteLocationNormalized,
  menu: { hasResponeMenu: boolean; siderMenus: RouteRecordRaw[] },
) => {
  if (to.name === 'saas-tenant-root') return true
  if (to.name === 'saas-admin/overview') return !includesPath(menu.siderMenus, to.path)
  if (!menu.hasResponeMenu || !to.matched.some(route => route.name === 'saas-console')) return false
  if (to.meta.hideInMenu || includesPath(menu.siderMenus, to.path)) return false
  // Vue Router 在刷新时只保留重定向后的地址。资产入口与业务平台共用页面，需保留其查询参数。
  if (to.name === 'saas-console/index') {
    if (to.query.tab === 'gateways' && includesPath(menu.siderMenus, '/workbench/gateways')) return false
    if (includesPath(menu.siderMenus, '/console') || includesPath(menu.siderMenus, '/console/navigation')) return false
  }
  return !to.redirectedFrom || !includesPath(menu.siderMenus, to.redirectedFrom.path)
}
