import { getMenuBusinessAppCode, resolveRootMenuBusinessAppCode } from '@jetlinks-web-core/utils/businessAppMenu'

export type LocaleMessages = Record<string, string>

export type MenuI18nMessages = Record<string, string | LocaleMessages | undefined> & {
  name?: LocaleMessages
}

export type MenuButton = {
  id?: string
  permissions?: Array<{
    permission: string
  }>
}

export type MenuItem = {
  id?: string
  code?: string
  name?: string
  url?: string
  sortIndex?: number
  describe?: string
  i18nName?: string
  i18nMessages?: MenuI18nMessages
  showPage?: string[]
  buttons?: MenuButton[]
  children?: MenuItem[]
  options?: {
    hasProtocol?: boolean
    show?: boolean
    meta?: Record<string, unknown>
    [key: string]: unknown
  }
  owner?: string
  appId?: string | null
}

export type MenuTreeNode = {
  id: string
  title: string
  children?: MenuTreeNode[]
}

export type MenuFilter = (menus: MenuItem[]) => MenuItem[] | Promise<MenuItem[]>

export const BASE_MENU_OWNER = 'iot'
export const APP_MENU_OWNER = 'app'
export const APP_MENU_GROUP_PREFIX = 'app:'

export interface MenuOwnerGroup {
  owner: string
  menus: MenuItem[]
  count: number
}

export interface MenuInitTabGroup {
  key: string
  owner: string
  appId?: string
  menus: MenuItem[]
  count: number
}

export const normalizeMenuOwner = (owner?: string | null, defaultOwner = BASE_MENU_OWNER): string => {
  const normalized = typeof owner === 'string' ? owner.trim() : ''
  return normalized || defaultOwner
}

export const normalizeMenuAppId = (appId?: string | null): string => (
  typeof appId === 'string' ? appId.trim() : ''
)

export const toAppMenuGroupKey = (appId: string): string => `${APP_MENU_GROUP_PREFIX}${appId}`

export const parseAppMenuGroupKey = (key: string): string | undefined => (
  key.startsWith(APP_MENU_GROUP_PREFIX) ? key.slice(APP_MENU_GROUP_PREFIX.length) || undefined : undefined
)

/** 统计菜单树中的叶子菜单数量，与初始化菜单摘要口径保持一致。 */
export const countLeafMenus = (menus: MenuItem[]): number => (
  menus.reduce((total, item) => (
    total + (item.children?.length ? countLeafMenus(item.children) : 1)
  ), 0)
)

/**
 * 按顶层 owner 分组展示菜单，与 initMenu 的分批写入归属保持一致。
 * 固定优先展示基础菜单（iot / 默认 owner）与应用菜单（app），其余非空 owner 按出现顺序追加。
 */
export const groupMenusByOwner = (
  menus: MenuItem[],
  defaultOwner = BASE_MENU_OWNER,
): MenuOwnerGroup[] => {
  const fallbackOwner = normalizeMenuOwner(defaultOwner, BASE_MENU_OWNER)
  const grouped = new Map<string, MenuItem[]>()

  for (const menu of menus) {
    const owner = normalizeMenuOwner(menu.owner, fallbackOwner)
    const items = grouped.get(owner) || []
    items.push(menu)
    grouped.set(owner, items)
  }

  const priorityOwners = Array.from(new Set([fallbackOwner, BASE_MENU_OWNER, APP_MENU_OWNER]))
  const orderedOwners = [
    ...priorityOwners.filter(owner => grouped.has(owner)),
    ...[...grouped.keys()].filter(owner => !priorityOwners.includes(owner)),
  ]

  return orderedOwners.map(owner => {
    const items = grouped.get(owner) || []
    return { owner, menus: items, count: countLeafMenus(items) }
  })
}

export const resolveActiveMenuOwner = (
  groups: MenuOwnerGroup[],
  currentOwner?: string,
): string => {
  if (!groups.length) return ''
  return groups.some(group => group.owner === currentOwner)
    ? currentOwner!
    : groups[0].owner
}

const resolveRootMenuAppId = (menu: MenuItem): string => {
  const byBusinessMeta = resolveRootMenuBusinessAppCode(menu, false)
  if (byBusinessMeta) return byBusinessMeta
  if (menu.owner !== APP_MENU_OWNER) return ''
  const direct = normalizeMenuAppId(menu.appId)
  if (direct) return direct
  const childAppIds = new Set<string>()
  const walk = (nodes?: MenuItem[]) => {
    for (const node of nodes || []) {
      const id = normalizeMenuAppId(node.appId)
      if (id) childAppIds.add(id)
      if (node.children?.length) walk(node.children)
    }
  }
  walk(menu.children)
  return childAppIds.size === 1 ? [...childAppIds][0] : ''
}

/**
 * 与角色「权限分配」一致的多 Tab 分组：
 * 1. 基础菜单（defaultOwner / iot）置顶；
 * 2. 携带 `options.meta.businessAppCode` 的业务应用菜单或历史 `owner === 'app'` 且携带 `appId` 的菜单，按应用标识各自独立一个 Tab（按 orderedAppIds 排序，其余按字典序）；
 * 3. 未携带应用标识的历史 `owner === 'app'` 菜单归入兜底「应用菜单（app）」Tab；
 * 4. 其余自定义 owner 按出现顺序追加。
 */
export const groupMenusForInitTabs = (
  menus: MenuItem[],
  defaultOwner = BASE_MENU_OWNER,
  orderedAppIds: string[] = [],
): MenuInitTabGroup[] => {
  const fallbackOwner = normalizeMenuOwner(defaultOwner, BASE_MENU_OWNER)
  const buckets = new Map<string, { owner: string; appId?: string; menus: MenuItem[] }>()

  for (const menu of menus) {
    const owner = normalizeMenuOwner(menu.owner, fallbackOwner)
    const appId = resolveRootMenuAppId(menu)
    const key = appId ? toAppMenuGroupKey(appId) : owner
    const bucket = buckets.get(key) || { owner, ...(appId ? { appId } : {}), menus: [] }
    bucket.menus.push(menu)
    buckets.set(key, bucket)
  }

  const baseKeys = Array.from(new Set([fallbackOwner, BASE_MENU_OWNER])).filter(key => buckets.has(key))
  const orderedIndex = new Map(orderedAppIds.map((id, index) => [id, index]))
  const appIdKeys = [...buckets.entries()]
    .filter(([, bucket]) => Boolean(bucket.appId))
    .sort(([, left], [, right]) => {
      const leftOrder = orderedIndex.get(left.appId!) ?? Number.MAX_SAFE_INTEGER
      const rightOrder = orderedIndex.get(right.appId!) ?? Number.MAX_SAFE_INTEGER
      if (leftOrder !== rightOrder) return leftOrder - rightOrder
      return left.appId!.localeCompare(right.appId!)
    })
    .map(([key]) => key)
  const ungroupedAppKeys = buckets.has(APP_MENU_OWNER) ? [APP_MENU_OWNER] : []
  const knownKeys = new Set([...baseKeys, ...appIdKeys, ...ungroupedAppKeys])
  const extraKeys = [...buckets.keys()].filter(key => !knownKeys.has(key))

  return [...baseKeys, ...appIdKeys, ...ungroupedAppKeys, ...extraKeys].map(key => {
    const bucket = buckets.get(key)!
    return {
      key,
      owner: bucket.owner,
      ...(bucket.appId ? { appId: bucket.appId } : {}),
      menus: bucket.menus,
      count: countLeafMenus(bucket.menus),
    }
  })
}

export const resolveActiveInitMenuTab = (
  groups: MenuInitTabGroup[],
  currentKey?: string,
): string => {
  if (!groups.length) return ''
  return groups.some(group => group.key === currentKey)
    ? currentKey!
    : groups[0].key
}

const getLocaleCandidates = (locale: string): readonly string[] => {
  const normalized = String(locale || '').toLowerCase()
  if (normalized.startsWith('en')) return ['en', 'en_US', 'en-US']
  if (normalized.startsWith('ja')) return ['ja', 'ja_JP', 'ja-JP']
  return ['zh_CN', 'zh', 'zh-CN']
}

const pickLocaleMessage = (
  messages: Record<string, unknown> | undefined,
  keys: readonly string[],
): string | undefined => {
  if (!messages) return undefined
  for (const key of keys) {
    const value = messages[key]
    if (typeof value === 'string' && value.trim()) return value
  }
  return undefined
}

export const resolveMenuDisplayName = (menu: MenuItem, locale: string): string => {
  const candidates = getLocaleCandidates(locale)
  const fromNameMap = pickLocaleMessage(menu.i18nMessages?.name, candidates)
  if (fromNameMap) return fromNameMap
  const fromFlat = pickLocaleMessage(menu.i18nMessages, candidates)
  if (fromFlat) return fromFlat
  return menu.i18nName || menu.name || menu.code || ''
}

export const getMenuRowKey = (record: MenuItem, defaultOwner = BASE_MENU_OWNER): string => {
  if (record.id) return record.id
  const owner = normalizeMenuOwner(record.owner, defaultOwner)
  const appId = getMenuBusinessAppCode(record)
    || (owner === APP_MENU_OWNER ? normalizeMenuAppId(record.appId) : '')
  return `${owner}:${appId}:${record.code || record.name || ''}`
}

export const applyMenuDefaults = (
  data: MenuItem[],
  defaultOwner = BASE_MENU_OWNER,
  inheritedAppId = '',
) => {
  const fallbackOwner = normalizeMenuOwner(defaultOwner, BASE_MENU_OWNER)
  data.forEach((item) => {
    item.options = Object.assign({ show: true }, item?.options || {})
    item.owner = normalizeMenuOwner(item.owner, fallbackOwner)
    const appId = item.owner === APP_MENU_OWNER
      ? (normalizeMenuAppId(item.appId) || inheritedAppId)
      : ''
    if (appId) item.appId = appId
    if (item.children) applyMenuDefaults(item.children, item.owner, appId)
  })
}

/** 按顶层 owner 组装初始化菜单提交载荷，并将个人中心菜单归入其所属 owner。 */
export const buildInitMenuPayloads = (
  menus: MenuItem[],
  userCenterMenu: MenuItem,
  defaultOwner = BASE_MENU_OWNER,
): Map<string, MenuItem[]> => {
  const fallbackOwner = normalizeMenuOwner(defaultOwner, BASE_MENU_OWNER)
  const menusByOwner = menus.reduce<Map<string, MenuItem[]>>((groups, menu) => {
    const owner = normalizeMenuOwner(menu.owner, fallbackOwner)
    const ownerMenus = groups.get(owner) || []
    ownerMenus.push(menu)
    groups.set(owner, ownerMenus)
    return groups
  }, new Map())

  const userCenterOwner = normalizeMenuOwner(userCenterMenu.owner, fallbackOwner)
  const userCenterMenus = menusByOwner.get(userCenterOwner) || []
  menusByOwner.set(userCenterOwner, [...userCenterMenus, userCenterMenu])
  return menusByOwner
}

export const collectExpandedKeys = (tree: MenuTreeNode[], level = 1): string[] => {
  return tree.reduce<string[]>((keys, item) => {
    if (item.children?.length && level < 3) {
      keys.push(item.id, ...collectExpandedKeys(item.children, level + 1))
    }

    return keys
  }, [])
}
