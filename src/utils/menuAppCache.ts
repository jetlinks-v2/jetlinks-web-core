export interface CachedMenuAppMeta {
  code: string
  name: string
  icon: string
  svgUrl?: string
  logoUrl?: string
  color: string
}

export interface MenuAppTabCache {
  activeAppCode: string | null
  activeAppMeta?: CachedMenuAppMeta | null
  updatedAt: number
}

export interface MenuAppPersistentCache {
  lastAppCode: string | null
  lastRouteByApp: Record<string, string>
  recentAppCodes: string[]
  updatedAt: number
}

const TAB_CACHE_PREFIX = 'jl.menuApp.tab.'
const PERSIST_CACHE_PREFIX = 'jl.menuApp.cache.'
const MAX_RECENT_APPS = 12

const safeRead = <T>(storage: Storage | undefined, key: string): T | null => {
  if (!storage) return null
  try {
    const raw = storage.getItem(key)
    return raw ? JSON.parse(raw) as T : null
  } catch {
    return null
  }
}

const safeWrite = (storage: Storage | undefined, key: string, value: unknown) => {
  if (!storage) return
  try {
    if (value == null) storage.removeItem(key)
    else storage.setItem(key, JSON.stringify(value))
  } catch {
    // 忽略无痕模式或配额限制
  }
}

export const getTabCacheKey = (scope: string) => `${TAB_CACHE_PREFIX}${scope}`
export const getPersistCacheKey = (scope: string) => `${PERSIST_CACHE_PREFIX}${scope}`

export const readMenuAppTabCache = (
  scope: string,
  storage: Storage | undefined = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
): MenuAppTabCache => {
  const parsed = safeRead<Partial<MenuAppTabCache>>(storage, getTabCacheKey(scope))
  return {
    activeAppCode: typeof parsed?.activeAppCode === 'string' && parsed.activeAppCode.trim()
      ? parsed.activeAppCode.trim()
      : null,
    activeAppMeta: parsed?.activeAppMeta && typeof parsed.activeAppMeta.code === 'string'
      ? parsed.activeAppMeta
      : null,
    updatedAt: typeof parsed?.updatedAt === 'number' ? parsed.updatedAt : 0,
  }
}

export const writeMenuAppTabCache = (
  scope: string,
  cache: Omit<MenuAppTabCache, 'updatedAt'>,
  storage: Storage | undefined = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
) => {
  safeWrite(storage, getTabCacheKey(scope), {
    activeAppCode: cache.activeAppCode || null,
    activeAppMeta: cache.activeAppCode ? (cache.activeAppMeta || null) : null,
    updatedAt: Date.now(),
  } satisfies MenuAppTabCache)
}

export const readMenuAppPersistentCache = (
  scope: string,
  storage: Storage | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined,
): MenuAppPersistentCache => {
  const parsed = safeRead<Partial<MenuAppPersistentCache>>(storage, getPersistCacheKey(scope))
  const lastRouteByApp: Record<string, string> = {}
  if (parsed?.lastRouteByApp && typeof parsed.lastRouteByApp === 'object') {
    Object.entries(parsed.lastRouteByApp).forEach(([code, path]) => {
      if (typeof path === 'string' && path.startsWith('/')) {
        lastRouteByApp[code] = path
      }
    })
  }
  const recentAppCodes = Array.isArray(parsed?.recentAppCodes)
    ? parsed.recentAppCodes.filter((c): c is string => typeof c === 'string' && !!c.trim()).slice(0, MAX_RECENT_APPS)
    : []

  return {
    lastAppCode: typeof parsed?.lastAppCode === 'string' && parsed.lastAppCode.trim()
      ? parsed.lastAppCode.trim()
      : null,
    lastRouteByApp,
    recentAppCodes,
    updatedAt: typeof parsed?.updatedAt === 'number' ? parsed.updatedAt : 0,
  }
}

export const writeMenuAppPersistentCache = (
  scope: string,
  cache: Omit<MenuAppPersistentCache, 'updatedAt'>,
  storage: Storage | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined,
) => {
  safeWrite(storage, getPersistCacheKey(scope), {
    lastAppCode: cache.lastAppCode || null,
    lastRouteByApp: cache.lastRouteByApp || {},
    recentAppCodes: (cache.recentAppCodes || []).slice(0, MAX_RECENT_APPS),
    updatedAt: Date.now(),
  } satisfies MenuAppPersistentCache)
}

export const recordAppRouteVisit = (
  current: MenuAppPersistentCache,
  appCode: string,
  fullPath: string,
): MenuAppPersistentCache => {
  const cleanCode = appCode.trim()
  const cleanPath = fullPath.trim()
  if (!cleanCode || !cleanPath.startsWith('/')) return current
  const nextRecent = [cleanCode, ...current.recentAppCodes.filter(c => c !== cleanCode)].slice(0, MAX_RECENT_APPS)
  return {
    lastAppCode: cleanCode,
    lastRouteByApp: {
      ...current.lastRouteByApp,
      [cleanCode]: cleanPath,
    },
    recentAppCodes: nextRecent,
    updatedAt: Date.now(),
  }
}

export const resolveAppRestoreTarget = (
  cachedFullPath: string | undefined,
  appRouteKeys: string[],
  fallbackEntryPath: string,
): string => {
  if (!cachedFullPath || !cachedFullPath.startsWith('/')) return fallbackEntryPath
  const [pathname] = cachedFullPath.split(/[?#]/)
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const belongsToApp = appRouteKeys.some(key => (
    normalized === key || (key !== '/' && normalized.startsWith(`${key}/`))
  ))
  return belongsToApp ? cachedFullPath : fallbackEntryPath
}

export const clearMenuAppCache = (
  scope: string,
  session: Storage | undefined = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
  local: Storage | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined,
) => {
  safeWrite(session, getTabCacheKey(scope), null)
  safeWrite(local, getPersistCacheKey(scope), null)
}
