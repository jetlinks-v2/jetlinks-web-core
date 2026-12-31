import { modules } from '@jetlinks-web-core/utils/modules'
import { normalizeModuleAppId } from '@jetlinks-web-core/utils/application-scope'
import { getDisplayBusinessAppCode } from '@jetlinks-web-core/utils/businessAppMenu'
import { getProjectCodeFromPathname, getProjectIdFromPathname } from '@jetlinks-web-core/utils/project-path'
import { getProjectStorage, isProjectStorageEnabled } from '@jetlinks-web-core/utils/project-storage'
import type {
  MenuItem,
  ModuleDefinition,
  SubscribedAppMeta,
} from '@jetlinks-web-core/types/module'

export interface ResolvedSubscribedAppMeta {
  moduleName: string
  priority: number
  meta: SubscribedAppMeta
}

type TranslateFn = (key: string) => string
type TranslateExistsFn = (key: string) => boolean

let collected: ResolvedSubscribedAppMeta[] | undefined

const getPriority = (definition: ModuleDefinition) => (
  typeof definition.priority === 'number' ? definition.priority : 0
)

const normalizeSortIndex = (value: unknown) => (
  typeof value === 'number' && Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER
)

const normalizeMeta = (raw: SubscribedAppMeta | undefined): SubscribedAppMeta | undefined => {
  if (!raw) return undefined
  const appId = normalizeModuleAppId(raw.appId)
  const nameKey = typeof raw.nameKey === 'string' ? raw.nameKey.trim() : ''
  if (!appId || !nameKey) return undefined
  return {
    ...raw,
    appId,
    nameKey,
    descKey: typeof raw.descKey === 'string' ? raw.descKey.trim() || undefined : undefined,
    fallbackName: typeof raw.fallbackName === 'string' ? raw.fallbackName.trim() || undefined : undefined,
  }
}

const collect = (): ResolvedSubscribedAppMeta[] => {
  if (collected) return collected

  const byAppId = new Map<string, ResolvedSubscribedAppMeta>()
  let loadedModules: ReturnType<typeof modules> = {}
  try {
    loadedModules = modules()
  } catch {
    loadedModules = {}
  }
  const entries = Object.values(loadedModules)
    .map(item => ({
      moduleName: item.name,
      priority: getPriority(item.default),
      definition: item.default,
    }))
    .sort((a, b) => b.priority - a.priority)

  for (const entry of entries) {
    let declared: SubscribedAppMeta | SubscribedAppMeta[] | undefined
    try {
      declared = entry.definition?.getSubscribedAppMeta?.()
    } catch (error) {
      console.warn(`[Subscribed Modules] Module "${entry.moduleName}" getSubscribedAppMeta failed:`, error)
      continue
    }
    const list = Array.isArray(declared) ? declared : declared ? [declared] : []
    for (const item of list) {
      const meta = normalizeMeta(item)
      if (!meta) continue
      if (byAppId.has(meta.appId)) continue
      byAppId.set(meta.appId, {
        moduleName: entry.moduleName,
        priority: entry.priority,
        meta,
      })
    }
  }

  collected = [...byAppId.values()].sort((a, b) => {
    const sortDiff = normalizeSortIndex(a.meta.sortIndex) - normalizeSortIndex(b.meta.sortIndex)
    return sortDiff !== 0 ? sortDiff : a.meta.appId.localeCompare(b.meta.appId)
  })
  return collected
}

/** 当前已装配模块声明的静态展示元数据，按 sortIndex 升序排列。 */
export const listSubscribedAppMetas = (): ResolvedSubscribedAppMeta[] => collect()

/** 按固定 appId 查询已装配模块的静态元数据。 */
export const getSubscribedAppMeta = (appId?: string): ResolvedSubscribedAppMeta | undefined => {
  const normalized = normalizeModuleAppId(appId)
  if (!normalized) return undefined
  return collect().find(item => item.meta.appId === normalized)
}

/** 仅测试与热更新场景使用。 */
export const resetSubscribedAppMetaCache = () => {
  collected = undefined
}

type MenuTreeLike = Partial<MenuItem> & {
  children?: MenuTreeLike[]
}

const isHiddenMenuNode = (node: MenuTreeLike): boolean => {
  if (node.isShow === false) return true
  const options = node.options as { show?: boolean; meta?: { hideInMenu?: boolean } } | undefined
  if (options?.show === false) return true
  if (options?.meta?.hideInMenu === true) return true
  const meta = node.meta as { hideInMenu?: boolean } | undefined
  return meta?.hideInMenu === true
}

const isLeafMenuAccessible = (node: MenuTreeLike): boolean => {
  if (isHiddenMenuNode(node)) return false
  const url = typeof node.url === 'string' ? node.url.trim() : ''
  const code = typeof node.code === 'string' ? node.code.trim() : ''
  return Boolean(url || code)
}

/**
 * 判断单个菜单子树中是否存在至少一条可访问叶子菜单。
 */
export const hasAccessibleLeafMenu = (node: MenuTreeLike | undefined): boolean => {
  if (!node || isHiddenMenuNode(node)) return false
  const children = Array.isArray(node.children) ? node.children : []
  if (children.length > 0) {
    return children.some(child => hasAccessibleLeafMenu(child))
  }
  return isLeafMenuAccessible(node)
}

/**
 * 从 `/menu/user-own/tree` 返回的授权菜单树中，聚合至少存在 1 条可访问叶子菜单的固定业务应用标识集合。
 *
 * 识别 `owner === 'iot'` 且携带 `options.meta.businessAppCode` 的业务应用菜单，同时兼容历史 `owner === 'app'` 且携带 `appId` 的菜单；
 * 忽略无应用标识、隐藏节点或空父分组。
 */
export const collectAuthorizedModuleAppIds = (menus: MenuTreeLike[] = []): Set<string> => {
  const authorized = new Set<string>()

  const visit = (nodes: MenuTreeLike[], inheritedOwner?: string, inheritedAppId?: string) => {
    for (const node of nodes) {
      if (!node || isHiddenMenuNode(node)) continue
      const owner = typeof node.owner === 'string' && node.owner.trim()
        ? node.owner.trim()
        : inheritedOwner
      const appId = getDisplayBusinessAppCode({ ...node, owner }, inheritedAppId || '')
      const children = Array.isArray(node.children) ? node.children : []

      if (children.length > 0) {
        visit(children, owner, appId)
        continue
      }

      if (appId && isLeafMenuAccessible(node)) {
        authorized.add(appId)
      }
    }
  }

  visit(menus)
  return authorized
}

/** 从授权菜单树中提取各业务应用的首个可见分组/菜单名作为动态新增服务的兜底展示名。 */
export const collectModuleFallbackNames = (menus: MenuTreeLike[] = []): Map<string, string> => {
  const names = new Map<string, string>()

  const visit = (nodes: MenuTreeLike[], inheritedOwner?: string, inheritedAppId?: string) => {
    for (const node of nodes) {
      if (!node || isHiddenMenuNode(node)) continue
      const owner = typeof node.owner === 'string' && node.owner.trim()
        ? node.owner.trim()
        : inheritedOwner
      const appId = getDisplayBusinessAppCode({ ...node, owner }, inheritedAppId || '')
      const label = typeof node.name === 'string' ? node.name.trim() : ''
      if (appId && label && !names.has(appId)) {
        names.set(appId, label)
      }
      const children = Array.isArray(node.children) ? node.children : []
      if (children.length > 0) {
        visit(children, owner, appId)
      }
    }
  }

  visit(menus)
  return names
}

/** 按三语键解析模块显示名称，缺失时回退核心多语言映射、fallbackName 或 appId。 */
export const resolveSubscribedAppName = (
  meta: Pick<SubscribedAppMeta, 'appId' | 'nameKey' | 'fallbackName'>,
  t?: TranslateFn,
  te?: TranslateExistsFn,
): string => {
  if (t && meta.nameKey) {
    const exists = te ? te(meta.nameKey) : true
    if (exists) {
      const translated = String(t(meta.nameKey) ?? '').trim()
      if (translated && translated !== meta.nameKey) return translated
    }
  }
  const coreKey = `SubscribedApps.${meta.appId}`
  if (t) {
    const exists = te ? te(coreKey) : true
    if (exists) {
      const translated = String(t(coreKey) ?? '').trim()
      if (translated && translated !== coreKey) return translated
    }
  }
  return meta.fallbackName || meta.appId
}

/**
 * 按前端多语言资源解析应用显示名称（优先已装配模块元数据，再查 core `SubscribedApps.{appId}`，最后回退给定兜底名或 appId）。
 * 供初始化菜单、权限分配、菜单配置、工作台挂件与独立应用外壳统一复用。
 */
export const resolveModuleAppDisplayName = (
  appId: string,
  t?: TranslateFn,
  te?: TranslateExistsFn,
  fallbackName?: string,
): string => {
  const normalized = normalizeModuleAppId(appId)
  if (!normalized) return fallbackName || ''
  const meta = getSubscribedAppMeta(normalized)?.meta
  if (meta) {
    return resolveSubscribedAppName(meta, t, te)
  }
  const coreKey = `SubscribedApps.${normalized}`
  if (t) {
    const exists = te ? te(coreKey) : true
    if (exists) {
      const translated = String(t(coreKey) ?? '').trim()
      if (translated && translated !== coreKey) return translated
    }
  }
  return (fallbackName || '').trim() || normalized
}

/** 按三语键解析模块简短说明文案。 */
export const resolveSubscribedAppDesc = (
  meta: Pick<SubscribedAppMeta, 'descKey'>,
  t?: TranslateFn,
  te?: TranslateExistsFn,
): string => {
  if (!t || !meta.descKey) return ''
  const exists = te ? te(meta.descKey) : true
  if (!exists) return ''
  const translated = String(t(meta.descKey) ?? '').trim()
  return translated && translated !== meta.descKey ? translated : ''
}

/** 解析当前项目展示名称（优先系统 front.title，回退项目本地缓存与项目编码）。 */
export const resolveProjectDisplayName = (frontTitle?: unknown, fallbackLabel = ''): string => {
  const normalizedFront = typeof frontTitle === 'string' ? frontTitle.trim() : ''
  if (normalizedFront) return normalizedFront

  const pathname = typeof window === 'undefined' ? '' : window.location.pathname
  const projectCode = getProjectCodeFromPathname(pathname)
    || (isProjectStorageEnabled() ? getProjectIdFromPathname(pathname) : '')
  const storage = projectCode ? getProjectStorage(projectCode) : undefined
  const cached = typeof storage?.projectName === 'string' && storage.projectName.trim()
    ? storage.projectName.trim()
    : typeof storage?.name === 'string' && storage.name.trim()
      ? storage.name.trim()
      : ''

  return cached || projectCode || fallbackLabel
}

/** 生成独立模块应用标签页标题：`{模块名} - {项目名}`。 */
export const formatModuleDocumentTitle = (moduleName: string, projectName?: string): string => {
  const left = moduleName.trim()
  const right = (projectName || '').trim()
  if (left && right && left !== right) return `${left} - ${right}`
  return left || right
}
