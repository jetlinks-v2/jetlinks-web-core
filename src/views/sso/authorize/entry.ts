import type { LocationQuery, RouteParams } from 'vue-router'
import { TOKEN_KEY } from '@jetlinks-web/constants'
import { LocalStore, setToken } from '@jetlinks-web/utils'
import { SSO_AUTHORIZATION_PATH } from '@jetlinks-web-core/router/login-session'
import {
  getApplicationSsoLoginUrl,
  isActiveSsoPopupAttempt,
  isContaminatedSsoToken,
  isNonScanRootToken,
  markNonScanRootToken,
  publishSsoPopupResult,
  readActiveSsoAttempt,
  recordContaminatedSsoToken,
} from '@jetlinks-web-core/utils/application-sso'
import {
  captureProjectStorageTokens,
  saveLoginTargetBaseline,
  type ProjectTokenBaseline,
} from '@jetlinks-web-core/utils/application-access'
import {
  APPLICATION_SCOPE_QUERY_KEY,
  getRouteQueryParam,
  PROJECT_APPLICATION_SCOPE,
  setRouteQueryParam,
} from '@jetlinks-web-core/utils/application-scope'
import { getApplicationIdFromPathname, getProjectCodeFromPathname, getProjectIdFromPathname, parseRuntimePathEntry } from '@jetlinks-web-core/utils/project-path'
import { createApplicationRuntimeHref, createCurrentRuntimeHref, createProjectRuntimeHref, getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage, isProjectStorageEnabled, setProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import { getToken } from '@jetlinks-web-core/utils/shared/storage'
import { getBaseApi, getRequestBaseApi } from '@jetlinks-web-core/utils/request-context'

function validAppId(value: string) {
  const id = value.trim()
  return id === '.' || id === '..' ? '' : id
}

function decodeAppId(segment: unknown) {
  if (typeof segment !== 'string') return ''
  try {
    return validAppId(decodeURIComponent(segment))
  } catch {
    return ''
  }
}

function returnUrl(value: string, current: URL, allowCallback = false) {
  if (!/^(?:https?:\/\/[^/]|\/(?!\/)|#\/)/i.test(value) || /[\\\x00-\x1f\x7f]/.test(value)) return
  try {
    const target = new URL(value, current.origin)
    if (target.protocol !== current.protocol || target.username || target.password || target.pathname.startsWith('//')) return
    if (target.origin === current.origin) {
      const paths = [target.pathname, target.hash.slice(1).split(/[?#]/)[0]]
      for (const path of paths) {
        const callback = SSO_AUTHORIZATION_PATH.exec(path)
        if (callback) {
          if (!allowCallback || (callback[1] && !decodeAppId(callback[1]))) return
          continue
        }
        const normalized = decodeURIComponent(path).replace(/\/+/g, '/').replace(/\/$/, '').toLowerCase()
        if (/\/(?:login|account\/center\/bind)$/.test(normalized)) return
        if (/\/sso\/authorize(?:\/|$)/.test(normalized)) return
      }
    }
    return target
  } catch {
    return
  }
}

export function readEntry(query: LocationQuery, params: RouteParams = {}) {
  const current = new URL(window.location.href)
  const param = (key: string) => {
    const value = query[key] ?? current.searchParams.get(key)
    return typeof value === 'string' ? value.trim() : ''
  }
  const binding = /^#\/account\/center\/bind\/?(?:\?|$)/.test(current.hash)
  const redirect = returnUrl(param('redirect'), current, binding)
  const projectPath = binding && redirect?.origin === current.origin && redirect.hash.startsWith('#/')
    ? getProjectCodeFromPathname(redirect.pathname) : ''
  const explicit = parseRuntimePathEntry(encodeURIComponent(param('pCode')))
  const pathnameEntry = SSO_AUTHORIZATION_PATH.exec(current.pathname)
  const hashEntry = SSO_AUTHORIZATION_PATH.exec(current.hash.slice(1).split(/[?#]/)[0])
  const code = (pathnameEntry ? '' : getProjectCodeFromLocation()) || projectPath || (explicit.type === 'project' ? explicit.code : '')
  const projectCode = isProjectStorageEnabled() && !/[\s/%\\?#]|^\.{1,2}$/.test(code) ? code : ''
  const pathId = decodeAppId((hashEntry ?? pathnameEntry)?.[1])
  const candidates = Array.isArray(params.appId) ? params.appId : [params.appId]
  const routeId = candidates.map(value => value === pathId ? pathId : decodeAppId(value)).find(Boolean)
  const appId = routeId || pathId || validAppId(param('appId'))
  if (binding && redirect?.origin === current.origin) {
    const callback = SSO_AUTHORIZATION_PATH.test(redirect.pathname) ? redirect.pathname + redirect.search : redirect.hash.slice(1)
    if (SSO_AUTHORIZATION_PATH.test(callback.split('?')[0])) {
      const redirectAppId = isProjectStorageEnabled() && typeof getApplicationIdFromPathname === 'function'
        ? getApplicationIdFromPathname(redirect.pathname)
        : ''
      const targetHref = redirectAppId && typeof createApplicationRuntimeHref === 'function'
        ? createApplicationRuntimeHref(redirectAppId, callback)
        : createProjectRuntimeHref(projectCode, callback)
      redirect.href = new URL(targetHref, current.origin).href
    }
  }
  const appStorageId = !projectCode && isProjectStorageEnabled() && typeof getProjectIdFromPathname === 'function'
    ? getProjectIdFromPathname()
    : ''
  const loginHref = appStorageId && typeof createCurrentRuntimeHref === 'function'
    ? createCurrentRuntimeHref('/login')
    : createProjectRuntimeHref(projectCode, '/login')
  return {
    projectCode, appId, appProvider: param('appProvider'), bindCode: param('code'),
    authorized: param('authorized') === '1',
    ssoAttempt: param('ssoAttempt'),
    error: param('message') || param('errorCode') || param('error'),
    redirect: redirect?.href || '', next: returnUrl(param('next'), current)?.href || '',
    login: loginHref,
  }
}

type Entry = ReturnType<typeof readEntry>

const buildRuntimeHref = (projectCode: string, hashPath: string) => {
  const appStorageId = !projectCode && isProjectStorageEnabled() && typeof getProjectIdFromPathname === 'function'
    ? getProjectIdFromPathname()
    : ''
  return appStorageId && typeof createCurrentRuntimeHref === 'function'
    ? createCurrentRuntimeHref(hashPath)
    : createProjectRuntimeHref(projectCode, hashPath)
}

export function startAuthorization(entry: Entry) {
  const params = new URLSearchParams({ authorized: '1' })
  const next = entry.next || entry.redirect
  if (next) params.set('next', next)
  if (entry.ssoAttempt) params.set('ssoAttempt', entry.ssoAttempt)
  const path = buildRuntimeHref(entry.projectCode, `/sso/authorize/${encodeURIComponent(entry.appId)}?${params}`)
  const callback = new URL(path, window.location.origin)
  return getApplicationSsoLoginUrl(getRequestBaseApi().replace(/\/+$/, ''), entry.appId, { redirect: callback.href })
}

const validToken = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export function sessionToken(projectCode: string) {
  const storageId = projectCode || (isProjectStorageEnabled() && typeof getProjectIdFromPathname === 'function' ? getProjectIdFromPathname() : '')
  return validToken(getProjectStorage(storageId)?.token) || validToken(LocalStore.get(TOKEN_KEY))
}

function saveSession(projectCode: string, token: string) {
  if (projectCode) {
    const existing = getProjectStorage(projectCode)
    setProjectStorage(projectCode, { ...existing, domain: projectCode, apiUrl: existing?.apiUrl || getBaseApi(), token })
  }
  setToken(token)
}

/**
 * 弹窗 SSO 回调只读解析当前网关凭证，不提前写入项目/应用存储；
 * 若本弹窗已被新尝试取代，则把当前共享网关凭证登记为污染值并中止，防止交错时序让新尝试误承接旧账号。
 */
export function resolvePopupAuthorizationResult(entry: Entry) {
  if (entry.error || !entry.authorized || !entry.appId || !entry.ssoAttempt) return
  const gatewayToken = validToken(LocalStore.get(TOKEN_KEY))
  const activeClaim = readActiveSsoAttempt()
  if (!activeClaim || activeClaim.attemptId !== entry.ssoAttempt) {
    if (gatewayToken) recordContaminatedSsoToken(gatewayToken)
    return
  }
  if (
    !gatewayToken ||
    isNonScanRootToken(gatewayToken) ||
    isContaminatedSsoToken(activeClaim, gatewayToken)
  ) {
    return
  }
  return {
    token: gatewayToken,
    gatewayToken,
  }
}

export function completeAuthorizationWithToken(entry: Entry): { target: string; token: string } | undefined {
  if (entry.error || !entry.authorized || !entry.appId) return
  const token = sessionToken(entry.projectCode)
  if (!token) return
  const storageId = entry.projectCode || (isProjectStorageEnabled() && typeof getProjectIdFromPathname === 'function' ? getProjectIdFromPathname() : '')
  if (entry.projectCode && !validToken(getProjectStorage(entry.projectCode)?.token)) {
    saveSession(entry.projectCode, token)
  } else if (storageId && !validToken(getProjectStorage(storageId)?.token)) {
    setToken(token)
  }
  return { target: entry.next || buildRuntimeHref(entry.projectCode, '/'), token }
}

export function completeAuthorization(entry: Entry) {
  return completeAuthorizationWithToken(entry)?.target
}

export function getBindingPopupAttemptId(redirectHref: string) {
  if (!redirectHref) return ''
  try {
    const target = new URL(redirectHref, window.location.origin)
    const hashQuery = target.hash.includes('?') ? target.hash.slice(target.hash.indexOf('?') + 1) : ''
    return new URLSearchParams(hashQuery).get('ssoAttempt')?.trim()
      || target.searchParams.get('ssoAttempt')?.trim()
      || ''
  } catch {
    return ''
  }
}

export interface BindingSessionSnapshot {
  rootToken?: string
  currentToken?: string
  projectCode: string
  projectToken?: string
  targetBaseline?: ProjectTokenBaseline
}

const readCurrentEntryToken = () => (
  typeof getToken === 'function' ? validToken(getToken()) : ''
)

/** 在非弹窗绑定提交前固定所有可能被写入的会话快照，防止迟到绑定响应覆盖其他标签页新建的会话。 */
export function captureBindingSessionSnapshot(entry: Entry): BindingSessionSnapshot {
  return {
    rootToken: validToken(LocalStore?.get?.(TOKEN_KEY)) || undefined,
    currentToken: readCurrentEntryToken() || undefined,
    projectCode: entry.projectCode,
    projectToken: entry.projectCode && isProjectStorageEnabled()
      ? (validToken(getProjectStorage(entry.projectCode)?.token) || undefined)
      : undefined,
    targetBaseline: typeof captureProjectStorageTokens === 'function' ? captureProjectStorageTokens() : undefined,
  }
}

export function hasBindingSessionConflict(
  snapshot: BindingSessionSnapshot,
  options: { incomingToken?: string; requireOriginalPresent?: boolean } = {},
): boolean {
  const currentRoot = validToken(LocalStore?.get?.(TOKEN_KEY)) || undefined
  const currentEntry = readCurrentEntryToken() || undefined
  const currentProject = snapshot.projectCode && isProjectStorageEnabled()
    ? (validToken(getProjectStorage(snapshot.projectCode)?.token) || undefined)
    : undefined

  if (currentRoot && currentRoot !== snapshot.rootToken && currentRoot !== options.incomingToken) return true
  if (currentEntry && currentEntry !== snapshot.currentToken && currentEntry !== options.incomingToken) return true
  if (snapshot.projectCode && currentProject && currentProject !== snapshot.projectToken && currentProject !== options.incomingToken) {
    return true
  }
  if (options.requireOriginalPresent) {
    if (snapshot.rootToken && !currentRoot) return true
    if (snapshot.currentToken && !currentEntry) return true
    if (snapshot.projectCode && snapshot.projectToken && !currentProject) return true
  }
  return false
}

export function finishBinding(
  entry: Entry,
  token: string,
  loggedIn = true,
  snapshot?: BindingSessionSnapshot,
): string | undefined {
  const popupAttempt = getBindingPopupAttemptId(entry.redirect)
  if (popupAttempt) {
    // 弹窗绑定交接不提前写共享项目/根存储；仅当本尝试仍为活动尝试时直接向发起窗口回传已核验凭证。
    if (isActiveSsoPopupAttempt(popupAttempt)) {
      publishSsoPopupResult(popupAttempt, { token, gatewayToken: token, verified: true })
    }
    return ''
  }
  if (snapshot && hasBindingSessionConflict(snapshot, { incomingToken: token, requireOriginalPresent: !loggedIn })) {
    return undefined
  }
  let baselineSaved = true
  if (loggedIn || (entry.projectCode && !getProjectStorage(entry.projectCode)?.token)) {
    saveSession(entry.projectCode, token)
    if (loggedIn && !entry.projectCode && typeof markNonScanRootToken === 'function') {
      markNonScanRootToken(token)
    }
    if (snapshot?.targetBaseline && typeof saveLoginTargetBaseline === 'function') {
      baselineSaved = saveLoginTargetBaseline(token, snapshot.targetBaseline)
    }
  }
  const targetHref = entry.redirect || entry.next || buildRuntimeHref(entry.projectCode, '/')
  if (
    !baselineSaved
    && isProjectStorageEnabled()
    && typeof getRouteQueryParam === 'function'
    && typeof setRouteQueryParam === 'function'
  ) {
    // 跨文档持久化通道（sessionStorage 与 window.name）均不可用时，显式停留在项目入口避免目标页重新采集并覆盖目标应用会话。
    try {
      const url = new URL(targetHref, window.location.origin)
      const isAppPath = typeof getApplicationIdFromPathname === 'function' && Boolean(getApplicationIdFromPathname(url.pathname))
      if (url.origin === window.location.origin && !isAppPath && getRouteQueryParam(url, APPLICATION_SCOPE_QUERY_KEY) === null) {
        setRouteQueryParam(url, APPLICATION_SCOPE_QUERY_KEY, PROJECT_APPLICATION_SCOPE)
        return url.toString()
      }
    } catch {
      // ignore
    }
  }
  return targetHref
}
