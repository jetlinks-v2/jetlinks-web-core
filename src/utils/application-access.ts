import {
  APPLICATION_SCOPE_QUERY_KEY,
  createApplicationCodeUrl,
  createApplicationRuntimeHref,
  deleteRouteQueryParam,
  getRouteQueryParam,
  setRouteQueryParam,
} from './application-scope'
import { getApplicationIdFromPathname, getProjectIdFromPathname } from './project-path'
import {
  getProjectStorage, setProjectStorage,
  isProjectStorageEnabled,
  type ProjectStorageInfo,
} from './project-storage'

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

/** 在首次路由守卫前承接项目凭据，随后清理地址中的 token。 */
export const consumeProjectApplicationEntry = (
  location: ApplicationBootstrapLocation = window.location,
  history: ApplicationBootstrapHistory = window.history,
  dependencies: ApplicationAccessDependencies = defaultDependencies,
): ProjectStorageInfo | undefined => {
  if (!dependencies.isProjectStorageEnabled()) return
  const url = new URL(location.href)
  const route = url.hash.split('?')[0]
  const projectHome = route === '#/' && getRouteQueryParam(url, 'projectEntry') === 'true'
  if (route !== '#/application-entry' && !projectHome) return
  const token = getRouteQueryParam(url, 'token')
  if (!token) return
  deleteRouteQueryParam(url, 'token')
  if (projectHome) deleteRouteQueryParam(url, 'projectEntry')
  history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`)
  const code = getRouteQueryParam(url, 'pCode')
  if (!code || url.pathname !== `/${encodeURIComponent(code)}/`) return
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
