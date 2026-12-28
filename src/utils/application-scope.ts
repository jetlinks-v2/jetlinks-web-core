import { isPrivateDeployment } from './deployment'
import { getOrganizationScope, normalizeOrganizationId } from './organization-scope'
import {
  createApplicationPathRuntimeHref,
  getApplicationIdFromPathname,
  getModuleAppIdFromPathname,
  normalizeBasePath,
  normalizeProjectHashPath,
} from './project-path'

export const APPLICATION_SCOPE_HEADER = 'X-Asset-Scope'
export const APPLICATION_SCOPE_QUERY_KEY = 'applicationScope'
export const PROJECT_APPLICATION_SCOPE = '__jetlinks_project__'

const APPLICATION_SCOPE_STORAGE_KEY = 'jetlinks-web:application-scope'
const APPLICATION_SCOPE_ENTRY_KEY = `${APPLICATION_SCOPE_STORAGE_KEY}:entry`

let memoryApplicationScope: { pathname?: string; scope: string } | undefined

type ApplicationIdentity = {
  id: string
}

type ApplicationScopeStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type RouteQueryLocation = Pick<Location, 'search'> & Partial<Pick<Location, 'hash' | 'pathname'>>
export type MenuApplicationScope = string | false | undefined
export type ApplicationRuntimeKind = 'module' | 'business'

export type ApplicationRuntimeEntry =
  | { type: 'application'; applicationId: string; kind: ApplicationRuntimeKind }
  | { type: 'tenant' | 'project'; applicationId?: undefined; kind?: undefined }

/** A requested application must never silently fall back to project menus. */
export class ApplicationEntryUnavailableError extends Error {
  constructor() {
    super('Application entry unavailable')
    this.name = 'ApplicationEntryUnavailableError'
  }
}

export const normalizeApplicationScope = (value: unknown) => typeof value === 'string'
  ? value.trim().replace(/^(business_application:)+/, '')
  : ''

export const normalizeModuleAppId = (value: unknown) => typeof value === 'string'
  ? value.trim()
  : ''

export const getBusinessApplicationScopeId = (entry: ApplicationRuntimeEntry) => (
  entry.type === 'application' && entry.kind !== 'module' ? entry.applicationId : undefined
)

export const isProjectApplicationScope = (value: unknown) => (
  normalizeApplicationScope(value) === PROJECT_APPLICATION_SCOPE
)

const getHashRouteQuery = (hash = '') => {
  const queryIndex = hash.indexOf('?')
  return queryIndex >= 0 ? new URLSearchParams(hash.slice(queryIndex + 1)) : undefined
}

const getRouteQuery = (location: RouteQueryLocation, key: string) => {
  const hashQuery = getHashRouteQuery(location.hash)
  return hashQuery?.has(key) ? hashQuery : new URLSearchParams(location.search)
}

/**
 * Read a query parameter from a hash route first, while retaining compatibility with
 * legacy links that placed router parameters before the hash.
 */
export const getRouteQueryParam = (location: RouteQueryLocation, key: string) => (
  getRouteQuery(location, key).get(key)
)

export const setRouteQueryParam = (url: URL, key: string, value: string) => {
  if (!url.hash.startsWith('#/')) {
    url.searchParams.set(key, value)
    return
  }

  const hash = url.hash.slice(1)
  const queryIndex = hash.indexOf('?')
  const hashPath = queryIndex >= 0 ? hash.slice(0, queryIndex) : hash
  const hashQuery = queryIndex >= 0
    ? new URLSearchParams(hash.slice(queryIndex + 1))
    : new URLSearchParams()
  hashQuery.set(key, value)
  url.hash = `${hashPath}?${hashQuery.toString()}`
}

export const deleteRouteQueryParam = (url: URL, key: string) => {
  // Clear both locations so links created by the previous non-hash-aware implementation are sanitized too.
  url.searchParams.delete(key)
  if (!url.hash.startsWith('#/')) return

  const hash = url.hash.slice(1)
  const queryIndex = hash.indexOf('?')
  if (queryIndex < 0) return

  const hashPath = hash.slice(0, queryIndex)
  const hashQuery = new URLSearchParams(hash.slice(queryIndex + 1))
  hashQuery.delete(key)
  url.hash = hashQuery.size ? `${hashPath}?${hashQuery.toString()}` : hashPath
}

const statusOf = (value: unknown) => {
  const status = Number(value)
  return Number.isFinite(status) ? status : undefined
}

/** 同时兼容请求异常和 HTTP 成功但业务失败的响应。 */
export const hasBusinessApplicationStatus = (value: unknown, status: number) => {
  const source = value as {
    status?: unknown
    response?: {
      status?: unknown
      data?: {
        status?: unknown
      }
    }
  }

  return statusOf(source?.status) === status
    || statusOf(source?.response?.status) === status
    || statusOf(source?.response?.data?.status) === status
}

export const isBusinessApplicationEndpointMissing = (value: unknown) => hasBusinessApplicationStatus(value, 404)

export const selectApplicationScope = <T extends ApplicationIdentity>(
  applications: T[],
  storedId?: string | null,
) => {
  const normalizedId = normalizeApplicationScope(storedId)
  return applications.find(item => item.id === normalizedId) || applications[0]
}

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null
)

const hasApplicationId = (value: unknown): value is ApplicationIdentity => (
  isRecord(value) && typeof value.id === 'string' && !!value.id
)

/** 启动时必须区分查询异常和有效空名单，后者才表示服务端没有返回可选应用。 */
export const parseBusinessApplications = <T extends ApplicationIdentity>(
  response: unknown,
): T[] | undefined => {
  if (!isRecord(response) || response.success === false || Number(response.status) >= 400) return
  if (Array.isArray(response)) {
    return response.filter(hasApplicationId) as T[]
  }

  const result = response.result
  if (Array.isArray(result)) {
    return result.filter(hasApplicationId) as T[]
  }

  if (isRecord(result)) {
    if (Array.isArray(result.data)) {
      return result.data.filter(hasApplicationId) as T[]
    }

    if (hasApplicationId(result)) {
      return [result as T]
    }
  }

  if (Array.isArray(response.data)) {
    return response.data.filter(hasApplicationId) as T[]
  }

  return hasApplicationId(response) ? [response as T] : undefined
}

/** 兼容只消费可选项的调用方，异常响应不提供任何可选应用。 */
export const normalizeBusinessApplications = <T extends ApplicationIdentity>(response: unknown): T[] => (
  parseBusinessApplications<T>(response) ?? []
)

const trimUrlEnd = (value: string) => value.endsWith('/') ? value.slice(0, -1) : value

export const createApplicationCodeUrl = (
  applicationCode?: unknown,
  baseUrl = window.location.origin,
) => {
  const code = normalizeApplicationScope(applicationCode).replace(/^\/+|\/+$/g, '')
  if (!code) return ''

  return new URL(`/app/${encodeURIComponent(code)}/`, baseUrl).toString()
}

export const resolveApplicationAccessUrl = (
  target?: unknown,
  applicationCode?: unknown,
  baseUrl = window.location.origin,
) => {
  const normalizedTarget = normalizeApplicationScope(target)
  const resolvedTarget = normalizedTarget || createApplicationCodeUrl(applicationCode, baseUrl)
  if (!resolvedTarget) return ''

  const normalizedUrl = /^https?:\/\//i.test(resolvedTarget) || resolvedTarget.startsWith('/')
    ? resolvedTarget
    : `https://${resolvedTarget}`

  return new URL(normalizedUrl, baseUrl).toString()
}

export const normalizeApplicationBaseUrl = (
  target?: unknown,
  applicationCode?: unknown,
  baseUrl = window.location.origin,
) => trimUrlEnd(resolveApplicationAccessUrl(target, applicationCode, baseUrl))

/** 只读读取当前标签页缓存的应用 Scope，不修改 sessionStorage。 */
export const readStoredApplicationScope = (
  location: RouteQueryLocation = window.location,
  storage: ApplicationScopeStorage = window.sessionStorage,
) => {
  try {
    if (location.pathname !== undefined
      && storage.getItem(APPLICATION_SCOPE_ENTRY_KEY) !== location.pathname) {
      if (memoryApplicationScope && memoryApplicationScope.pathname === location.pathname) {
        return memoryApplicationScope.scope || undefined
      }
      return undefined
    }
    const stored = normalizeApplicationScope(storage.getItem(APPLICATION_SCOPE_STORAGE_KEY))
    if (stored) return stored
  } catch {
    // ignore
  }
  if (memoryApplicationScope && (location.pathname === undefined || memoryApplicationScope.pathname === location.pathname)) {
    return memoryApplicationScope.scope || undefined
  }
  return undefined
}

/**
 * Resolve the application menu scope for the current browser tab.
 *
 * The query parameter bootstraps a newly opened application tab. Session storage keeps
 * the same scope within this entry without leaking it to another project or tenant.
 */
export const getApplicationScopeFromLocation = (
  location: RouteQueryLocation = window.location,
  storage: ApplicationScopeStorage = window.sessionStorage,
) => {
  const query = getRouteQuery(location, APPLICATION_SCOPE_QUERY_KEY)

  if (query.has(APPLICATION_SCOPE_QUERY_KEY)) {
    const scope = normalizeApplicationScope(query.get(APPLICATION_SCOPE_QUERY_KEY))
    setApplicationScope(scope, storage, location)
    return scope || undefined
  }

  const applicationId = getApplicationIdFromPathname(location.pathname || '')
  if (applicationId) return applicationId

  return readStoredApplicationScope(location, storage)
}

/** Resolve one entry identity for all consumers; pathname `/app/{projectCode}/{appId}` takes precedence over query/storage. */
export const resolveApplicationRuntimeEntry = (
  projectRuntime: boolean,
  storedScope?: string,
  subApp = false,
  location: RouteQueryLocation = window.location,
  storage: ApplicationScopeStorage = window.sessionStorage,
): ApplicationRuntimeEntry => {
  const basePath = import.meta.env?.BASE_URL
  const moduleAppId = typeof getModuleAppIdFromPathname === 'function'
    ? getModuleAppIdFromPathname(location.pathname || '', basePath)
    : ''
  if (!subApp && moduleAppId) return { type: 'application', applicationId: moduleAppId, kind: 'module' }

  const applicationId = getApplicationIdFromPathname(location.pathname || '', basePath)
  if (!subApp && applicationId) return { type: 'application', applicationId, kind: 'business' }
  if (subApp || !projectRuntime) return { type: projectRuntime ? 'project' : 'tenant' }

  const queryScope = getRouteQueryParam(location, APPLICATION_SCOPE_QUERY_KEY)
  if (queryScope !== null) {
    const scope = getApplicationScopeFromLocation(location, storage)
    if (!scope || isProjectApplicationScope(scope)) {
      return { type: 'project' }
    }
    return { type: 'application', applicationId: scope, kind: 'business' }
  }

  const scope = normalizeApplicationScope(storedScope) || getApplicationScopeFromLocation(location, storage)

  return scope && !isProjectApplicationScope(scope)
    ? { type: 'application', applicationId: scope, kind: 'business' }
    : { type: 'project' }
}

/** Serialize application IDs only at the transport boundary, including already-prefixed IDs. */
export const getApplicationScopeHeader = (scope?: string) => {
  const id = normalizeApplicationScope(scope)
  return id && !isProjectApplicationScope(id) ? `business_application:${id}` : undefined
}

/** Carry the entry through internal navigation without replacing an explicit route choice. */
export const preserveApplicationScopeQuery = <T extends Record<string, unknown>>(
  query: T,
  applicationId?: string,
) => applicationId !== undefined && !Object.prototype.hasOwnProperty.call(query, APPLICATION_SCOPE_QUERY_KEY)
  ? { ...query, [APPLICATION_SCOPE_QUERY_KEY]: applicationId }
  : query

const readScopeHeader = (value: unknown): unknown[] => {
  if (typeof value !== 'string') return []
  if (!value.trimStart().startsWith('[')) return [value]
  try {
    return JSON.parse(value)
  } catch {
    return []
  }
}

export const applyApplicationScopeHeaders = (
  headers: Record<string, unknown>,
  applicationScope: MenuApplicationScope,
  currentApplicationId?: string,
  projectContext?: false,
  orgScope?: false | string,
) => {
  const scopes = new Map<string, string>()
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() !== APPLICATION_SCOPE_HEADER.toLowerCase()) continue
    for (const value of readScopeHeader(headers[key])) {
      if (typeof value !== 'string') continue
      const match = /^([a-z][a-z0-9_-]*):(.+)$/.exec(value.trim())
      if (match?.[2].trim()) scopes.set(match[1], match[2].trim())
    }
    delete headers[key]
  }

  const application = projectContext === false || applicationScope === false
    ? undefined
    : getApplicationScopeHeader(applicationScope || scopes.get('business_application') || currentApplicationId)
  const organization = orgScope === false ? undefined : normalizeOrganizationId(
    orgScope ?? scopes.get('org') ?? (projectContext === false ? undefined : getOrganizationScope(currentApplicationId)),
  )
  scopes.delete('business_application')
  scopes.delete('org')
  const values = [application, organization && `org:${organization}`].filter(Boolean)
  for (const [type, id] of scopes) values.push(`${type}:${id}`)
  if (values.length) headers[APPLICATION_SCOPE_HEADER] = values.length === 1 ? values[0] : JSON.stringify(values)
}

export const resolveMenuApplicationScope = (
  applicationScope: MenuApplicationScope,
  location: RouteQueryLocation = window.location,
  storage: ApplicationScopeStorage = window.sessionStorage,
) => (
  (() => {
    const resolved = applicationScope === false
      ? undefined
      : applicationScope ?? getApplicationScopeFromLocation(location, storage)
    return isProjectApplicationScope(resolved) ? undefined : normalizeApplicationScope(resolved) || undefined
  })()
)

/**
 * Persist the active application for this browser tab only.
 *
 * Bind the cache to its pathname; URLs and SaaS entry storage remain the entry identity.
 * 返回是否成功写入 sessionStorage；写入失败时保留同文档内存兜底，供调用方按需规范化 URL。
 */
export const setApplicationScope = (
  applicationId?: string,
  storage: ApplicationScopeStorage = window.sessionStorage,
  location: RouteQueryLocation | undefined = typeof window === 'undefined' ? undefined : window.location,
): boolean => {
  const normalizedId = normalizeApplicationScope(applicationId)
  if (!normalizedId) {
    memoryApplicationScope = undefined
  }
  try {
    if (normalizedId) {
      storage.setItem(APPLICATION_SCOPE_STORAGE_KEY, normalizedId)
      if (location?.pathname !== undefined) storage.setItem(APPLICATION_SCOPE_ENTRY_KEY, location.pathname)
      memoryApplicationScope = undefined
      return true
    }
    storage.removeItem(APPLICATION_SCOPE_STORAGE_KEY)
    storage.removeItem(APPLICATION_SCOPE_ENTRY_KEY)
    return true
  } catch {
    // sessionStorage 配额耗尽或受限时保留同文档按路径绑定的内存兜底，避免丢弃 X-Asset-Scope。
    if (normalizedId) {
      memoryApplicationScope = { pathname: location?.pathname, scope: normalizedId }
    }
    return false
  }
}

/** 私有化安装目录固定，只有此时需要通过 hash 查询参数携带应用身份。 */
export const createApplicationRuntimeHref = (applicationId: string, path = '/') => {
  if (!isPrivateDeployment()) return createApplicationPathRuntimeHref(applicationId, path)

  const base = normalizeBasePath(import.meta.env.BASE_URL)
  const normalized = normalizeProjectHashPath(path)
  const queryIndex = normalized.indexOf('?')
  const route = queryIndex < 0 ? normalized : normalized.slice(0, queryIndex)
  const query = new URLSearchParams(queryIndex < 0 ? '' : normalized.slice(queryIndex + 1))
  query.set(APPLICATION_SCOPE_QUERY_KEY, applicationId)
  return `${base}#${route}?${query}`
}

export const createApplicationScopeUrl = (
  target: string,
  applicationId: string,
  baseUrl = window.location.origin,
  applicationCode?: string,
) => {
  const targetUrl = resolveApplicationAccessUrl(target, applicationCode, baseUrl)
  if (!targetUrl) return ''

  const url = new URL(targetUrl)
  setRouteQueryParam(url, APPLICATION_SCOPE_QUERY_KEY, applicationId)
  return url.toString()
}
