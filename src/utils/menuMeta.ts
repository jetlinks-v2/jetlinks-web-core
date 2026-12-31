import type { RouteMeta } from 'vue-router'
import type { MenuButton, MenuItem } from '@jetlinks-web-core/types/module'
import { isComingSoonMenuMeta } from './menuBadge'
import { getMenuLocaleText } from './menuLocale'
import { getMenuBusinessAppCode } from './businessAppMenu'

export const handleMeta = (item: MenuItem, isApp: boolean): RouteMeta => {
  const _meta = {
    ...(item.options?.meta || {}),
    ...(item.meta || {})
  } as RouteMeta & { options?: Record<string, any>; routeName?: string }
  const businessAppCode = getMenuBusinessAppCode(item)
  const sortIndex = typeof item.sortIndex === 'number' && Number.isFinite(item.sortIndex)
    ? item.sortIndex
    : undefined

  return {
    ..._meta,
    ...(businessAppCode ? { businessAppCode } : {}),
    ...(sortIndex !== undefined ? { menuSortIndex: sortIndex } : {}),
    menuOwner: item.owner,
    menuCode: item.code,
    routeTarget: item.options?.routeTarget,
    menuApp: item.options?.app,
    id: item.id,
    icon: item.icon,
    desc: getMenuLocaleText(item, 'describe'),
    title: getMenuLocaleText(item),
    hideInMenu: _meta.hideInMenu === true || _meta.options?.show === false || item.options?.show === false, // 隐藏菜单
    isApp
  }
}

export const isRoutePlaceholderMenu = (item: MenuItem) => (
  isComingSoonMenuMeta(handleMeta(item, Boolean(item.appId) && item.owner !== 'app'))
)

export const getMenuAliasCodes = (item: MenuItem, meta: RouteMeta) => {
  return [
    item.code,
    (meta as Record<string, any>)?.componentCode,
    item.options?.componentCode,
    (meta as Record<string, any>)?.routeName,
    item.options?.routeName
  ].filter(Boolean) as string[]
}

export const handleAuthMenu = (menuData: MenuItem[], cb: (code: string, buttons: Array<MenuButton['id']>) => void) => {
  for (const { code, buttons, children } of menuData || []) {
    if (buttons) cb(code, buttons.map(button => button.id))
    if (children) handleAuthMenu(children, cb)
  }
}
