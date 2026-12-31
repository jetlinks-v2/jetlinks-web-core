import type { MenuItem } from '@jetlinks-web-core/types/module'

export const BUSINESS_APP_META_KEY = 'businessAppCode'

/** 四个固定行业业务应用模块的标准编码与默认排序权重（消防 10 / 园区 20 / 养老 30 / 物业 40）。 */
export const KNOWN_BUSINESS_APP_ORDER = [
  'fire-control',
  'smart-park',
  'eldercare',
  'property-base',
] as const

export type KnownBusinessAppCode = (typeof KNOWN_BUSINESS_APP_ORDER)[number]

/** 在项目左侧侧栏收拢为单个总入口、点击新开独立标签页（保留原独立外壳）的业务应用。 */
const NEW_TAB_BUSINESS_APP_CODES = new Set<string>(['fire-control'])

export type BusinessAppMenuLike = {
  id?: string | null
  code?: string | null
  name?: string | null
  url?: string | null
  icon?: string | null
  sortIndex?: number | null
  owner?: string | null
  appId?: string | null
  isShow?: boolean
  options?: Record<string, any>
  meta?: Record<string, any>
  children?: BusinessAppMenuLike[] | null
}

export const normalizeBusinessAppCode = (value?: unknown): string => (
  typeof value === 'string' ? value.trim() : ''
)

export const isNewTabBusinessApp = (code?: unknown): boolean => {
  const normalized = normalizeBusinessAppCode(code)
  return Boolean(normalized && NEW_TAB_BUSINESS_APP_CODES.has(normalized))
}

/**
 * 读取菜单节点的结构性业务应用编码（`options.meta.businessAppCode` / `meta.businessAppCode`），
 * 缺失时沿用传入的父级继承值。绝不把 `owner !== 'app'` 的外部嵌入式 `appId` 误认作业务应用编码。
 */
export const getMenuBusinessAppCode = (
  item?: BusinessAppMenuLike | null,
  inherited = '',
): string => {
  if (!item || typeof item !== 'object') return normalizeBusinessAppCode(inherited)
  const fromOptionsMeta = normalizeBusinessAppCode(item.options?.meta?.[BUSINESS_APP_META_KEY])
  if (fromOptionsMeta) return fromOptionsMeta
  const fromMeta = normalizeBusinessAppCode(item.meta?.[BUSINESS_APP_META_KEY])
  if (fromMeta) return fromMeta
  return normalizeBusinessAppCode(inherited)
}

/**
 * 读取兼容展示分组的业务应用标识：优先结构性 `businessAppCode`，仅在 `owner === 'app'` 时回退旧 `appId`。
 */
export const getDisplayBusinessAppCode = (
  item?: BusinessAppMenuLike | null,
  inherited = '',
): string => {
  const direct = getMenuBusinessAppCode(item)
  if (direct) return direct
  if (item?.owner === 'app') {
    const legacyAppId = normalizeBusinessAppCode(item.appId)
    if (legacyAppId) return legacyAppId
  }
  return normalizeBusinessAppCode(inherited)
}

/**
 * 解析顶层菜单树所属的唯一业务应用标识：优先读取根节点，根节点缺失时仅当全部非空后代同属一个应用才继承。
 */
export const resolveRootMenuBusinessAppCode = (
  menu?: BusinessAppMenuLike | null,
  allowLegacyAppOwner = true,
): string => {
  if (!menu) return ''
  const read = (node: BusinessAppMenuLike) => (
    allowLegacyAppOwner ? getDisplayBusinessAppCode(node) : getMenuBusinessAppCode(node)
  )
  const direct = read(menu)
  if (direct) return direct

  const childCodes = new Set<string>()
  const walk = (nodes?: BusinessAppMenuLike[] | null) => {
    for (const node of nodes || []) {
      if (!node) continue
      const code = read(node)
      if (code) childCodes.add(code)
      if (node.children?.length) walk(node.children)
    }
  }
  walk(menu.children)
  return childCodes.size === 1 ? [...childCodes][0] : ''
}

export const isMenuNodeHidden = (node?: BusinessAppMenuLike | null): boolean => {
  if (!node) return true
  if (node.isShow === false) return true
  if (node.options?.show === false) return true
  if (node.options?.meta?.hideInMenu === true) return true
  return node.meta?.hideInMenu === true
}

export const hasVisibleAccessibleLeaf = (nodes?: BusinessAppMenuLike[] | null): boolean => {
  for (const node of nodes || []) {
    if (!node || isMenuNodeHidden(node)) continue
    const children = Array.isArray(node.children) ? node.children : []
    if (children.length > 0) {
      if (hasVisibleAccessibleLeaf(children)) return true
      continue
    }
    const url = typeof node.url === 'string' ? node.url.trim() : ''
    const code = typeof node.code === 'string' ? node.code.trim() : ''
    if (url || code) return true
  }
  return false
}

export const resolveFirstVisibleMenuPath = (node?: BusinessAppMenuLike | null): string => {
  if (!node || isMenuNodeHidden(node)) return ''
  const children = Array.isArray(node.children) ? node.children : []
  if (children.length > 0) {
    for (const child of children) {
      const childPath = resolveFirstVisibleMenuPath(child)
      if (childPath) return childPath
    }
  }
  return typeof node.url === 'string' ? node.url.trim() : ''
}

const attachBusinessAppCode = <T extends BusinessAppMenuLike>(node: T, code: string): T => {
  if (!code || getMenuBusinessAppCode(node) === code) return node
  return {
    ...node,
    options: {
      ...(node.options || {}),
      meta: {
        ...(node.options?.meta || {}),
        [BUSINESS_APP_META_KEY]: code,
      },
    },
  }
}

/**
 * 兼容期在读取授权树后、执行模块过滤器之前，按精确菜单 ID 回填本地目录声明的 `businessAppCode`。
 * 仅补充展示分组元数据，绝不增加菜单、按钮或权限，也不按名称/URL 猜测。
 */
export const annotateBusinessAppCodeFromCatalog = <T extends BusinessAppMenuLike>(
  authorized: T[],
  catalog: BusinessAppMenuLike[],
): T[] => {
  const idToAppCode = new Map<string, string>()
  const indexCatalog = (nodes?: BusinessAppMenuLike[] | null, inherited = '') => {
    for (const node of nodes || []) {
      if (!node) continue
      const code = getMenuBusinessAppCode(node, inherited)
      const id = typeof node.id === 'string' ? node.id.trim() : ''
      if (id && code && !idToAppCode.has(id)) {
        idToAppCode.set(id, code)
      }
      if (node.children?.length) indexCatalog(node.children, code)
    }
  }
  indexCatalog(catalog)
  if (!idToAppCode.size) return authorized

  const walk = (nodes: T[], inherited = ''): T[] => nodes.map(node => {
    const id = typeof node.id === 'string' ? node.id.trim() : ''
    const resolvedCode = getMenuBusinessAppCode(node)
      || (id ? idToAppCode.get(id) || '' : '')
      || inherited
    const nextChildren = Array.isArray(node.children)
      ? walk(node.children as T[], resolvedCode)
      : node.children
    const base = resolvedCode ? attachBusinessAppCode(node, resolvedCode) : node
    return nextChildren !== node.children ? { ...base, children: nextChildren } : base
  })

  return walk(authorized)
}

/**
 * 独立模块标签页（如 `/app/{projectCode}/fire-control/#/`）从 `owner: 'iot'` 授权树中递归提取指定业务应用子树。
 * 兼容回退匹配历史 `owner === 'app' && appId === targetCode`。
 */
export const extractBusinessAppSubtree = <T extends BusinessAppMenuLike>(
  menus: T[],
  targetAppCode: string,
): T[] => {
  const target = normalizeBusinessAppCode(targetAppCode)
  if (!target) return []

  const visit = (nodes: T[], inherited = ''): T[] => {
    const matched: T[] = []
    for (const node of nodes || []) {
      if (!node) continue
      const effectiveCode = getDisplayBusinessAppCode(node, inherited)
      const nextChildren = Array.isArray(node.children)
        ? visit(node.children as T[], effectiveCode)
        : undefined
      if (effectiveCode === target) {
        matched.push({
          ...attachBusinessAppCode(node, target),
          ...(Array.isArray(node.children) ? { children: nextChildren } : {}),
        })
      } else if (nextChildren && nextChildren.length > 0) {
        matched.push({
          ...node,
          children: nextChildren,
        })
      }
    }
    return matched
  }

  return visit(menus)
}

/**
 * 在项目主标签页加载 `owner: 'iot'` 授权树时，将声明为新开独立标签页的业务应用（如 `fire-control`）
 * 剥离出内联路由树，防止其菜单路由和按钮权限混入项目主标签页。
 */
export const splitStandaloneBusinessAppMenus = <T extends BusinessAppMenuLike>(
  menus: T[],
): { inlineMenus: T[]; standaloneMenusByApp: Record<string, T[]> } => {
  const standaloneBuckets = new Map<string, T[]>()

  const pushStandalone = (appCode: string, node: T) => {
    const list = standaloneBuckets.get(appCode) || []
    list.push(node)
    standaloneBuckets.set(appCode, list)
  }

  const visit = (nodes: T[], inherited = ''): T[] => {
    const inline: T[] = []
    for (const node of nodes || []) {
      if (!node) continue
      const effectiveCode = getMenuBusinessAppCode(node, inherited)
      if (isNewTabBusinessApp(effectiveCode)) {
        pushStandalone(effectiveCode, attachBusinessAppCode(node, effectiveCode))
        continue
      }
      if (Array.isArray(node.children) && node.children.length > 0) {
        const nextChildren = visit(node.children as T[], effectiveCode)
        const hadOnlyStandalone = nextChildren.length === 0
          && node.children.some(child => isNewTabBusinessApp(getMenuBusinessAppCode(child, effectiveCode)))
        if (hadOnlyStandalone) continue
        inline.push(nextChildren !== node.children ? { ...node, children: nextChildren } : node)
        continue
      }
      inline.push(node)
    }
    return inline
  }

  const inlineMenus = visit(menus)
  const standaloneMenusByApp: Record<string, T[]> = {}
  for (const [code, items] of standaloneBuckets.entries()) {
    standaloneMenusByApp[code] = items
  }
  return { inlineMenus, standaloneMenusByApp }
}

/** 仅用于测试和类型检查时把任意菜单数组转为标准 MenuItem[]。 */
export type StandaloneBusinessAppMenuMap = Record<string, MenuItem[]>
