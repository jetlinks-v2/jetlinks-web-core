import {
  APPLICATION_SCOPE_QUERY_KEY,
  createApplicationCodeUrl,
  createApplicationRuntimeHref,
  deleteRouteQueryParam,
  getRouteQueryParam,
  setRouteQueryParam,
} from './application-scope'
import {
  getApplicationIdFromPathname,
  getModuleAppIdFromPathname,
  getProjectCodeFromPathname,
  getProjectIdFromPathname,
} from './project-path'
import {
  getProjectStorage, setProjectStorage,
  isProjectStorageEnabled,
  PROJECT_STORAGE_PREFIX,
  type ProjectStorageInfo,
} from './project-storage'
import { fingerprintToken } from './application-sso'

export const APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY = 'applicationAccess'

const APPLICATION_ACCESS_BOOTSTRAP_VERSION = 1

export type ApplicationAccessLocation = Pick<Location, 'origin' | 'pathname'>
export type ApplicationBootstrapLocation = Pick<Location, 'href'>
export type ApplicationBootstrapHistory = Pick<History, 'state' | 'replaceState'>

export interface ApplicationAccessOptions {
  applicationId: string
  applicationName?: string
  domain?: string
  currentProjectCode?: string
  /** 独立部署没有项目会话时，复用当前请求使用的登录上下文。 */
  accessContext?: ProjectStorageInfo
  path?: string
  location?: ApplicationAccessLocation
}

export type ApplicationAccessFailureReason =
  | 'missing-application-code'
  | 'missing-project-storage'
  | 'invalid-project-storage'
  | 'invalid-target'

export type ApplicationAccessResult = {
  success: true
  url: string
  crossOrigin: boolean
  projectStorage?: ProjectStorageInfo
} | {
  success: false
  reason: ApplicationAccessFailureReason
}

export type ApplicationBootstrapResult = {
  status: 'none'
} | {
  status: 'applied'
  applicationCode: string
  applicationId: string
  projectStorage: ProjectStorageInfo
} | {
  status: 'invalid'
  reason: 'invalid-bootstrap'
    | 'application-code-mismatch'
    | 'application-scope-mismatch'
    | 'storage-write-failed'
}

export interface ApplicationAccessDependencies {
  getProjectStorage: typeof getProjectStorage
  setProjectStorage: typeof setProjectStorage
  createApplicationRuntimeHref: typeof createApplicationRuntimeHref
  isProjectStorageEnabled: typeof isProjectStorageEnabled
}

interface ApplicationAccessBootstrapPayload {
  version: number
  applicationCode: string
  applicationId: string
  projectStorage: ProjectStorageInfo
}

const defaultDependencies: ApplicationAccessDependencies = {
  getProjectStorage,
  setProjectStorage,
  createApplicationRuntimeHref,
  isProjectStorageEnabled,
}

const normalizeText = (value: unknown) => typeof value === 'string' ? value.trim() : ''

const normalizeApplicationCode = (value: unknown) => (
  normalizeText(value).replace(/^\/+|\/+$/g, '')
)

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
)

const normalizeProjectStorage = (value: unknown): ProjectStorageInfo | undefined => {
  if (!isRecord(value)) return undefined

  const token = normalizeText(value.token)
  if (!token) return undefined

  return {
    token: value.token as string,
    apiUrl: value.apiUrl as string,
    domain: typeof value.domain === 'string' ? value.domain : undefined,
    runtime: typeof value.runtime === 'string' ? value.runtime : undefined,
    id: typeof value.id === 'string' ? value.id : undefined,
    name: typeof value.name === 'string' ? value.name : undefined,
    projectName: typeof value.projectName === 'string' ? value.projectName : undefined,
    scope: typeof value.scope === 'string' ? value.scope : undefined,
  }
}

const copyProjectStorage = (
  source: ProjectStorageInfo,
  applicationName?: string,
  applicationScope?: string,
): ProjectStorageInfo | undefined => {
  const projectStorage = normalizeProjectStorage(source)
  if (!projectStorage) return undefined

  const name = normalizeText(applicationName) || projectStorage.name
  const projectName = normalizeText(source.projectName) || projectStorage.name
  const scope = normalizeApplicationCode(applicationScope) || projectStorage.scope
  return { ...projectStorage, name, projectName, scope }
}

const resolveTargetOrigin = (target: unknown, currentOrigin: string) => {
  const normalizedTarget = normalizeText(target)
  if (!normalizedTarget) return new URL(currentOrigin).origin

  const targetUrl = normalizedTarget.startsWith('/')
    ? new URL(normalizedTarget, currentOrigin)
    : new URL(
      /^https?:\/\//i.test(normalizedTarget) ? normalizedTarget : `https://${normalizedTarget}`,
    )

  return ['http:', 'https:'].includes(targetUrl.protocol) ? targetUrl.origin : ''
}

const createBootstrapPayload = (
  applicationCode: string,
  applicationId: string,
  projectStorage: ProjectStorageInfo,
): ApplicationAccessBootstrapPayload => ({
  version: APPLICATION_ACCESS_BOOTSTRAP_VERSION,
  applicationCode,
  applicationId,
  projectStorage,
})

/**
 * Prepare an application runtime URL from project storage or the current login context.
 *
 * Same-Origin targets are written immediately. Cross-Origin targets receive a one-time
 * bootstrap payload because one Origin cannot write another Origin's localStorage.
 */
export const prepareApplicationAccess = (
  options: ApplicationAccessOptions,
  dependencies: ApplicationAccessDependencies = defaultDependencies,
): ApplicationAccessResult => {
  const location = options.location || window.location
  const applicationCode = normalizeApplicationCode(options.applicationId)
  if (!applicationCode) {
    return { success: false, reason: 'missing-application-code' }
  }

  let targetOrigin = ''
  try {
    targetOrigin = resolveTargetOrigin(options.domain, location.origin)
  } catch {
    return { success: false, reason: 'invalid-target' }
  }
  if (!targetOrigin) {
    return { success: false, reason: 'invalid-target' }
  }

  const runtimeHref = dependencies.createApplicationRuntimeHref(applicationCode, options.path || '/')
  const url = new URL(runtimeHref, targetOrigin)

  const crossOrigin = url.origin !== new URL(location.origin).origin

  if (!dependencies.isProjectStorageEnabled()) {
    return crossOrigin
      ? { success: false, reason: 'missing-project-storage' }
      : {
          success: true,
          url: url.toString(),
          crossOrigin,
        }
  }

  const currentProjectCode = normalizeApplicationCode(options.currentProjectCode)
    || getProjectIdFromPathname(location.pathname)
  const currentProjectStorage = dependencies.getProjectStorage(currentProjectCode)
    || options.accessContext
  if (!currentProjectStorage) {
    return { success: false, reason: 'missing-project-storage' }
  }

  // 本地会话优先保留项目凭证，但缺失的租户域名应从当前有效请求上下文补齐。
  // options.domain 是目标站点地址，不能作为 X-Tenant-Domain 写入会话。
  const projectStorage = copyProjectStorage({
    ...currentProjectStorage,
    domain: normalizeText(currentProjectStorage.domain)
      || normalizeText(options.accessContext?.domain)
      || undefined,
  }, options.applicationName, applicationCode)
  if (!projectStorage) {
    return { success: false, reason: 'invalid-project-storage' }
  }

  if (crossOrigin) {
    // The token is removed by the target runtime before router/session initialization.
    setRouteQueryParam(
      url,
      APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY,
      JSON.stringify(createBootstrapPayload(applicationCode, applicationCode, projectStorage)),
    )
  } else {
    dependencies.setProjectStorage(applicationCode, projectStorage)
  }

  return {
    success: true,
    url: url.toString(),
    crossOrigin,
    projectStorage,
  }
}

const clearBootstrapQuery = (
  url: URL,
  history: ApplicationBootstrapHistory,
) => {
  deleteRouteQueryParam(url, APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY)
  history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

/** 在首次路由守卫前承接项目凭据（含 /app/{projectCode}/{appId}/ 跨源首跳），随后清理地址中的 token。 */
export const consumeProjectApplicationEntry = (
  location: ApplicationBootstrapLocation = window.location,
  history: ApplicationBootstrapHistory = window.history,
  dependencies: ApplicationAccessDependencies = defaultDependencies,
): ProjectStorageInfo | undefined => {
  if (!dependencies.isProjectStorageEnabled()) return
  const url = new URL(location.href)
  const route = url.hash.split('?')[0]
  const moduleAppId = getModuleAppIdFromPathname(url.pathname)
  const projectHome = route === '#/' && getRouteQueryParam(url, 'projectEntry') === 'true'
  if (route !== '#/application-entry' && !projectHome && !moduleAppId) return
  const token = getRouteQueryParam(url, 'token')
  if (!token) return
  deleteRouteQueryParam(url, 'token')
  if (projectHome) deleteRouteQueryParam(url, 'projectEntry')
  history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`)
  const code = getRouteQueryParam(url, 'pCode')
  const matchesPathname = moduleAppId
    ? getProjectCodeFromPathname(url.pathname) === code
    : url.pathname === `/${encodeURIComponent(code || '')}/`
  if (!code || !matchesPathname) return
  const project = {
    domain: code,
    token,
    name: getRouteQueryParam(url, 'pName') || undefined,
    runtime: getRouteQueryParam(url, 'pRuntime') || undefined,
    id: getRouteQueryParam(url, 'pId') || undefined,
  }
  dependencies.setProjectStorage(code, project)
  return project
}

const parseBootstrapPayload = (value: string): ApplicationAccessBootstrapPayload | undefined => {
  try {
    const payload = JSON.parse(value) as unknown
    if (!isRecord(payload) || payload.version !== APPLICATION_ACCESS_BOOTSTRAP_VERSION) {
      return undefined
    }

    const applicationCode = normalizeApplicationCode(payload.applicationCode)
    const applicationId = normalizeText(payload.applicationId)
    const projectStorage = normalizeProjectStorage(payload.projectStorage)
    if (!applicationCode || !applicationId || !projectStorage) return undefined

    return {
      version: APPLICATION_ACCESS_BOOTSTRAP_VERSION,
      applicationCode,
      applicationId,
      projectStorage,
    }
  } catch {
    return undefined
  }
}

/**
 * Consume a cross-Origin application bootstrap before router/session initialization.
 *
 * The sensitive query value is removed for both valid and invalid payloads so it cannot
 * survive reloads, browser history copies, or generic query persistence in App.vue.
 */
export const consumeApplicationAccessBootstrap = (
  location: ApplicationBootstrapLocation = window.location,
  history: ApplicationBootstrapHistory = window.history,
  dependencies: ApplicationAccessDependencies = defaultDependencies,
): ApplicationBootstrapResult => {
  const url = new URL(location.href)
  const rawPayload = getRouteQueryParam(url, APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY)
  if (rawPayload === null) return { status: 'none' }

  const payload = parseBootstrapPayload(rawPayload)
  if (!payload) {
    clearBootstrapQuery(url, history)
    return { status: 'invalid', reason: 'invalid-bootstrap' }
  }

  const pathApplicationId = getApplicationIdFromPathname(url.pathname)
  const pathnameCode = pathApplicationId || getProjectIdFromPathname(url.pathname)
  if (pathnameCode !== payload.applicationCode) {
    clearBootstrapQuery(url, history)
    return { status: 'invalid', reason: 'application-code-mismatch' }
  }

  const queryScope = getRouteQueryParam(url, APPLICATION_SCOPE_QUERY_KEY)
  // 规范入口无需额外 Scope，但交接中的各个应用标识必须一致。旧入口仍须显式声明 Scope。
  const storedScope = payload.projectStorage.scope
  const pathMismatch = pathApplicationId && (pathApplicationId !== payload.applicationId
    || (storedScope && storedScope !== pathApplicationId))
  if (pathMismatch || (queryScope ?? pathApplicationId) !== payload.applicationId) {
    clearBootstrapQuery(url, history)
    return { status: 'invalid', reason: 'application-scope-mismatch' }
  }

  try {
    dependencies.setProjectStorage(payload.applicationCode, payload.projectStorage)
  } catch {
    clearBootstrapQuery(url, history)
    return { status: 'invalid', reason: 'storage-write-failed' }
  }

  clearBootstrapQuery(url, history)
  return {
    status: 'applied',
    applicationCode: payload.applicationCode,
    applicationId: payload.applicationId,
    projectStorage: payload.projectStorage,
  }
}

const TARGET_SESSION_CONFLICT_STORAGE_KEY = 'jetlinks-runtime:default-entry-target-conflicts'
const LOGIN_TARGET_BASELINE_STORAGE_KEY = 'jetlinks-runtime:login-target-baseline'
const WINDOW_NAME_BASELINE_PREFIX = '__jetlinks_login_target_baseline__:'
const WINDOW_NAME_LOGOUT_PREFIX = '__jetlinks_logout_consumed__:'
const LOGIN_TARGET_BASELINE_TTL_MS = 2 * 60 * 1000
const MAX_TARGET_CONFLICT_ENTRIES = 16

export type ProjectTokenBaseline = Map<string, string | undefined> | 'untrusted'

interface TargetSessionConflictRecord {
  sourceTokenFp: string
  targetAppId: string
  targetTokenFp: string
}

interface LoginTargetBaselineRecord {
  sourceTokenFp: string
  tokenFingerprints: Record<string, string>
  createdAt: number
}

let activeSessionBaseline: {
  sourceTokenFp: string
  baseline: ProjectTokenBaseline
} | undefined
let memoryTargetSessionConflicts: TargetSessionConflictRecord[] = []
const notifiedTargetSessionConflicts = new Set<string>()

const readTargetSessionConflicts = (): TargetSessionConflictRecord[] => {
  if (typeof sessionStorage === 'undefined') return []
  try {
    const raw = sessionStorage.getItem(TARGET_SESSION_CONFLICT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is TargetSessionConflictRecord => (
      !!item
      && typeof item === 'object'
      && typeof item.sourceTokenFp === 'string'
      && typeof item.targetAppId === 'string'
      && typeof item.targetTokenFp === 'string'
    ))
  } catch {
    return []
  }
}

export const isSameOriginApplicationTarget = (
  customDomain: unknown,
  currentOrigin = window.location.origin,
) => {
  try {
    const targetOrigin = resolveTargetOrigin(customDomain, currentOrigin)
    return Boolean(targetOrigin) && targetOrigin === new URL(currentOrigin).origin
  } catch {
    return false
  }
}

/** 采集全部同源 project_* 条目的不可逆凭证指纹基线，绝不在内存或会话存储保留明文副本。 */
export const captureProjectStorageTokens = (): Map<string, string | undefined> | undefined => {
  if (!isProjectStorageEnabled() || typeof localStorage === 'undefined') return undefined
  if (typeof localStorage.length !== 'number' || typeof localStorage.key !== 'function') return undefined
  const snapshot = new Map<string, string | undefined>()
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i)
    if (!key || !key.startsWith(PROJECT_STORAGE_PREFIX)) continue
    const code = key.slice(PROJECT_STORAGE_PREFIX.length)
    const token = getProjectStorage(code)?.token || undefined
    snapshot.set(code, token ? fingerprintToken(token) : undefined)
  }
  return snapshot
}

export const hasProjectStorageTokenChanged = (
  baseline: ProjectTokenBaseline | undefined,
  projectCode: string,
  latestToken: string | undefined,
  fallbackInitialToken?: string,
): boolean => {
  if (!latestToken) return false
  if (baseline === 'untrusted') return true
  if (baseline) {
    return fingerprintToken(latestToken) !== baseline.get(projectCode)
  }
  return latestToken !== fallbackInitialToken
}

const parseBaselineRecord = (
  raw: string,
  expectedSourceFp: string,
):
  | { status: 'matched'; baseline: Map<string, string | undefined> }
  | { status: 'expired-matched' | 'expired-other' | 'invalid' | 'other' } => {
  try {
    const parsed = JSON.parse(raw) as Partial<LoginTargetBaselineRecord>
    if (
      !parsed
      || typeof parsed !== 'object'
      || typeof parsed.sourceTokenFp !== 'string'
      || typeof parsed.createdAt !== 'number'
      || !parsed.tokenFingerprints
      || typeof parsed.tokenFingerprints !== 'object'
    ) {
      return { status: 'invalid' }
    }
    const isExpired = Date.now() - parsed.createdAt > LOGIN_TARGET_BASELINE_TTL_MS
    if (parsed.sourceTokenFp !== expectedSourceFp) {
      return { status: isExpired ? 'expired-other' : 'other' }
    }
    if (isExpired) {
      // 属于当前登录会话但尚未完成默认应用交接就已过期的基线，必须降级为不可信（untrusted），
      // 绝不能删除后重新采集当前 localStorage，否则会覆盖期间其他标签页新建的应用会话。
      return { status: 'expired-matched' }
    }
    const snapshot = new Map<string, string | undefined>()
    for (const [code, fp] of Object.entries(parsed.tokenFingerprints)) {
      if (typeof fp === 'string' && fp) snapshot.set(code, fp)
    }
    return { status: 'matched', baseline: snapshot }
  } catch {
    return { status: 'invalid' }
  }
}

const clearWindowNameBaseline = () => {
  if (typeof window === 'undefined') return
  try {
    if (typeof window.name === 'string' && window.name.startsWith(WINDOW_NAME_BASELINE_PREFIX)) {
      window.name = ''
    }
  } catch {
    // ignore
  }
}

/**
 * 跨文档登录交接（SSO / 跨项目登录）前保存一次性目标会话指纹基线，供目标入口启动时复核。
 * 返回 false 表示跨文档持久化通道（sessionStorage 与 window.name）均不可用，调用方需保守避免自动覆盖。
 */
export const saveLoginTargetBaseline = (
  sourceToken: string | undefined,
  baseline: ProjectTokenBaseline | undefined,
): boolean => {
  if (!isProjectStorageEnabled() || !sourceToken || !baseline) return true
  const sourceTokenFp = fingerprintToken(sourceToken)
  activeSessionBaseline = { sourceTokenFp, baseline }
  if (baseline === 'untrusted') return false

  const tokenFingerprints: Record<string, string> = {}
  baseline.forEach((fp, code) => {
    if (fp) tokenFingerprints[code] = fp
  })
  const serialized = JSON.stringify({
    sourceTokenFp,
    tokenFingerprints,
    createdAt: Date.now(),
  } satisfies LoginTargetBaselineRecord)

  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(LOGIN_TARGET_BASELINE_STORAGE_KEY, serialized)
      clearWindowNameBaseline()
      return true
    } catch {
      // 尝试释放本模块旧缓存后重试一次，缓解 sessionStorage 配额紧张场景。
      try {
        sessionStorage.removeItem(LOGIN_TARGET_BASELINE_STORAGE_KEY)
        sessionStorage.removeItem(TARGET_SESSION_CONFLICT_STORAGE_KEY)
        sessionStorage.setItem(LOGIN_TARGET_BASELINE_STORAGE_KEY, serialized)
        clearWindowNameBaseline()
        return true
      } catch {
        // 继续回退至同标签页 window.name 通道。
      }
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const currentName = typeof window.name === 'string' ? window.name : ''
      if (
        !currentName
        || currentName.startsWith(WINDOW_NAME_BASELINE_PREFIX)
        || currentName.startsWith(WINDOW_NAME_LOGOUT_PREFIX)
      ) {
        window.name = `${WINDOW_NAME_BASELINE_PREFIX}${serialized}`
        if (window.name === `${WINDOW_NAME_BASELINE_PREFIX}${serialized}`) {
          return true
        }
      }
    } catch {
      // window.name 不可写时走保守降级
    }
  }

  activeSessionBaseline = { sourceTokenFp, baseline: 'untrusted' }
  return false
}

/** 非破坏性读取持久化基线（保留至默认应用决策完成后再按来源会话清理，防止首次启动期间刷新或超过 TTL 丢失基线）。 */
export const readLoginTargetBaseline = (
  sourceToken: string | undefined,
): ProjectTokenBaseline | undefined => {
  if (!isProjectStorageEnabled() || !sourceToken) return undefined
  const expectedSourceFp = fingerprintToken(sourceToken)

  if (typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(LOGIN_TARGET_BASELINE_STORAGE_KEY)
      if (raw) {
        const parsed = parseBaselineRecord(raw, expectedSourceFp)
        if (parsed.status === 'matched') {
          activeSessionBaseline = { sourceTokenFp: expectedSourceFp, baseline: parsed.baseline }
          return parsed.baseline
        }
        if (parsed.status === 'expired-matched') {
          activeSessionBaseline = { sourceTokenFp: expectedSourceFp, baseline: 'untrusted' }
          return 'untrusted'
        }
        if (parsed.status === 'expired-other' || parsed.status === 'invalid') {
          sessionStorage.removeItem(LOGIN_TARGET_BASELINE_STORAGE_KEY)
        }
      }
    } catch {
      // ignore
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const currentName = typeof window.name === 'string' ? window.name : ''
      if (currentName.startsWith(WINDOW_NAME_BASELINE_PREFIX)) {
        const raw = currentName.slice(WINDOW_NAME_BASELINE_PREFIX.length)
        const parsed = parseBaselineRecord(raw, expectedSourceFp)
        if (parsed.status === 'matched') {
          activeSessionBaseline = { sourceTokenFp: expectedSourceFp, baseline: parsed.baseline }
          return parsed.baseline
        }
        if (parsed.status === 'expired-matched') {
          activeSessionBaseline = { sourceTokenFp: expectedSourceFp, baseline: 'untrusted' }
          return 'untrusted'
        }
        if (parsed.status === 'expired-other' || parsed.status === 'invalid') {
          window.name = ''
        }
      }
    } catch {
      // ignore
    }
  }

  return undefined
}

export const consumeLoginTargetBaseline = (
  sourceToken: string | undefined,
): ProjectTokenBaseline | undefined => {
  const baseline = readLoginTargetBaseline(sourceToken)
  if (baseline) clearLoginTargetBaseline(sourceToken)
  return baseline
}

/** 同一会话内的并发或连续启动共享首次绑定基线，避免第二次启动把其他标签页新会话当成初始值。 */
export const resolveSessionTargetBaseline = (
  sourceToken: string | undefined,
): ProjectTokenBaseline | undefined => {
  if (!isProjectStorageEnabled()) return undefined
  const sourceTokenFp = sourceToken ? fingerprintToken(sourceToken) : ''
  if (sourceTokenFp && activeSessionBaseline && activeSessionBaseline.sourceTokenFp === sourceTokenFp) {
    return activeSessionBaseline.baseline
  }
  const persisted = readLoginTargetBaseline(sourceToken)
  if (persisted) return persisted
  const captured = captureProjectStorageTokens()
  if (sourceTokenFp && captured) {
    activeSessionBaseline = { sourceTokenFp, baseline: captured }
  }
  return captured
}

export const clearLoginTargetBaseline = (sourceToken?: string) => {
  const targetSourceFp = sourceToken ? fingerprintToken(sourceToken) : undefined
  if (!targetSourceFp) {
    activeSessionBaseline = undefined
    memoryTargetSessionConflicts = []
    notifiedTargetSessionConflicts.clear()
  }
  if (typeof sessionStorage !== 'undefined') {
    try {
      if (!targetSourceFp) {
        sessionStorage.removeItem(LOGIN_TARGET_BASELINE_STORAGE_KEY)
      } else {
        const raw = sessionStorage.getItem(LOGIN_TARGET_BASELINE_STORAGE_KEY)
        if (raw) {
          const parsed = parseBaselineRecord(raw, targetSourceFp)
          if (parsed.status !== 'other') {
            sessionStorage.removeItem(LOGIN_TARGET_BASELINE_STORAGE_KEY)
          }
        }
      }
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined') {
    try {
      const currentName = typeof window.name === 'string' ? window.name : ''
      if (currentName.startsWith(WINDOW_NAME_BASELINE_PREFIX)) {
        if (!targetSourceFp) {
          window.name = ''
        } else {
          const raw = currentName.slice(WINDOW_NAME_BASELINE_PREFIX.length)
          const parsed = parseBaselineRecord(raw, targetSourceFp)
          if (parsed.status !== 'other') {
            window.name = ''
          }
        }
      }
    } catch {
      // ignore
    }
  }
}

/** 记录本标签页因目标应用新会话而中止自动进入的指纹，避免紧接的路由启动重新覆盖该目标会话。返回是否成功写入 sessionStorage。 */
export const markTargetSessionConflict = (
  sourceToken: string | undefined,
  targetAppId: string,
  targetToken: string | undefined,
): boolean => {
  if (!isProjectStorageEnabled() || !targetAppId || !targetToken) return false
  const sourceTokenFp = sourceToken ? fingerprintToken(sourceToken) : ''
  const targetTokenFp = fingerprintToken(targetToken)
  const record: TargetSessionConflictRecord = { sourceTokenFp, targetAppId, targetTokenFp }
  memoryTargetSessionConflicts = [
    ...memoryTargetSessionConflicts.filter(item => !(
      item.sourceTokenFp === sourceTokenFp && item.targetAppId === targetAppId
    )),
    record,
  ].slice(-MAX_TARGET_CONFLICT_ENTRIES)
  if (typeof sessionStorage === 'undefined') return false
  const existing = readTargetSessionConflicts().filter(item => !(
    item.sourceTokenFp === sourceTokenFp && item.targetAppId === targetAppId
  ))
  existing.push(record)
  const trimmed = existing.slice(-MAX_TARGET_CONFLICT_ENTRIES)
  try {
    sessionStorage.setItem(TARGET_SESSION_CONFLICT_STORAGE_KEY, JSON.stringify(trimmed))
    return true
  } catch {
    // 忽略 sessionStorage 写入受限场景，保留内存兜底与 window.name 基线
    return false
  }
}

export const hasTargetSessionConflict = (
  sourceToken: string | undefined,
  targetAppId: string,
  targetToken: string | undefined,
): boolean => {
  if (!isProjectStorageEnabled() || !targetAppId || !targetToken) return false
  const sourceTokenFp = sourceToken ? fingerprintToken(sourceToken) : ''
  const targetTokenFp = fingerprintToken(targetToken)
  const matches = (item: TargetSessionConflictRecord) => (
    item.sourceTokenFp === sourceTokenFp
    && item.targetAppId === targetAppId
    && item.targetTokenFp === targetTokenFp
  )
  return memoryTargetSessionConflicts.some(matches) || readTargetSessionConflicts().some(matches)
}

/** 按 (来源会话, 目标应用, 目标凭证) 对冲突提示去重，统一覆盖即时、延后与跨文档启动分支。 */
export const claimTargetSessionConflictNotification = (
  sourceToken: string | undefined,
  targetAppId: string,
  targetToken: string | undefined,
): boolean => {
  if (!targetAppId) return false
  const key = `${sourceToken ? fingerprintToken(sourceToken) : ''}:${targetAppId}:${targetToken ? fingerprintToken(targetToken) : ''}`
  if (notifiedTargetSessionConflicts.has(key)) return false
  notifiedTargetSessionConflicts.add(key)
  if (notifiedTargetSessionConflicts.size > MAX_TARGET_CONFLICT_ENTRIES) {
    const oldest = notifiedTargetSessionConflicts.values().next().value
    if (oldest) notifiedTargetSessionConflicts.delete(oldest)
  }
  return true
}

export const createApplicationAccessDisplayUrl = (
  applicationId: string,
  domain?: string,
  baseUrl = window.location.origin,
) => {
  const applicationCode = normalizeApplicationCode(applicationId)
  if (!applicationCode) return ''

  try {
    const origin = resolveTargetOrigin(domain, baseUrl)
    return origin ? createApplicationCodeUrl(applicationCode, origin) : ''
  } catch {
    return ''
  }
}
