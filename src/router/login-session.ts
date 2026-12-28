import { removeToken } from '@jetlinks-web/utils'
import { APPLICATION_SCOPE_QUERY_KEY, deleteRouteQueryParam, getRouteQueryParam } from '@jetlinks-web-core/utils/application-scope'
import { isProjectRuntime } from '@jetlinks-web-core/utils/project-runtime'
import { isProjectStorageEnabled } from '@jetlinks-web-core/utils/project-storage'
import { isActiveLogoutLoginReason, LOGIN_REASON_QUERY_KEY } from './login-navigation'

export const LOGOUT_AUTH_QUERY_KEYS = ['clearToken', 'token', 'from', 'applicationAccess', 'loginRedirect'] as const

type LogoutConsumedState = '1' | 'local'

const LOGOUT_CONSUMED_STORAGE_PREFIX = 'jetlinks-web:logout-entry-consumed:'
const WINDOW_NAME_LOGOUT_PREFIX = '__jetlinks_logout_consumed__:'
const WINDOW_NAME_BASELINE_PREFIX = '__jetlinks_login_target_baseline__:'

const consumedLogoutPaths = new Map<string, LogoutConsumedState>()

const consumedStorageKey = (pathname: string) => `${LOGOUT_CONSUMED_STORAGE_PREFIX}${pathname}`

const readWindowNameLogoutRecord = (): { pathname: string; state: LogoutConsumedState } | undefined => {
  if (typeof window === 'undefined') return undefined
  try {
    const currentName = typeof window.name === 'string' ? window.name : ''
    if (!currentName.startsWith(WINDOW_NAME_LOGOUT_PREFIX)) return undefined
    const parsed = JSON.parse(currentName.slice(WINDOW_NAME_LOGOUT_PREFIX.length)) as Partial<{ pathname: string; state: LogoutConsumedState }>
    if (typeof parsed?.pathname === 'string' && (parsed.state === '1' || parsed.state === 'local')) {
      return { pathname: parsed.pathname, state: parsed.state }
    }
    window.name = ''
  } catch {
    // ignore
  }
  return undefined
}

const clearWindowNameLogoutRecord = (pathname?: string) => {
  if (typeof window === 'undefined') return
  try {
    const currentName = typeof window.name === 'string' ? window.name : ''
    if (!currentName.startsWith(WINDOW_NAME_LOGOUT_PREFIX)) return
    if (!pathname) {
      window.name = ''
      return
    }
    const record = readWindowNameLogoutRecord()
    if (!record || record.pathname === pathname) {
      window.name = ''
    }
  } catch {
    // ignore
  }
}

const writeWindowNameLogoutRecord = (pathname: string, state: LogoutConsumedState): boolean => {
  if (typeof window === 'undefined') return false
  try {
    const currentName = typeof window.name === 'string' ? window.name : ''
    if (
      !currentName
      || currentName.startsWith(WINDOW_NAME_LOGOUT_PREFIX)
      || currentName.startsWith(WINDOW_NAME_BASELINE_PREFIX)
    ) {
      const encoded = `${WINDOW_NAME_LOGOUT_PREFIX}${JSON.stringify({ pathname, state })}`
      window.name = encoded
      return window.name === encoded
    }
  } catch {
    // ignore
  }
  return false
}

const getLogoutEntryState = (pathname: string): LogoutConsumedState | null => {
  const memoryState = consumedLogoutPaths.get(pathname)
  if (memoryState) return memoryState
  try {
    if (typeof sessionStorage !== 'undefined') {
      const stored = sessionStorage.getItem(consumedStorageKey(pathname))
      if (stored === '1' || stored === 'local') return stored
    }
  } catch {
    // ignore
  }
  const windowRecord = readWindowNameLogoutRecord()
  if (windowRecord?.pathname === pathname) return windowRecord.state
  return null
}

/**
 * 标记指定入口已完成退出消费；local=true 表示同会话存储已由 jumpLogin 本地清理，落地时不再重复删 token。
 * 返回是否成功写入跨文档持久化通道（sessionStorage 或 window.name）。
 */
export const markLogoutEntryConsumed = (pathname: string, options?: { local?: boolean }): boolean => {
  if (!pathname) return false
  const state: LogoutConsumedState = options?.local ? 'local' : '1'
  consumedLogoutPaths.set(pathname, state)
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(consumedStorageKey(pathname), state)
      clearWindowNameLogoutRecord(pathname)
      return true
    }
  } catch {
    // sessionStorage 配额耗尽时回退至同标签页 window.name 通道，保持跨文档防重。
  }
  return writeWindowNameLogoutRecord(pathname, state)
}

/** 仅按明确目标入口重置消费标记，不得清空其他入口的防重状态。 */
export const resetLogoutLoginEntryConsumed = (pathname: string) => {
  if (!pathname) return
  consumedLogoutPaths.delete(pathname)
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(consumedStorageKey(pathname))
    }
  } catch {
    // ignore
  }
  clearWindowNameLogoutRecord(pathname)
}

/** 结束本入口一次性的同源本地退出去重标记（降级为普通已消费态 '1'），避免后续跨站 clearToken=true 被吞。 */
export const demoteLocalLogoutEntry = (pathname?: string) => {
  const target = pathname || (typeof window !== 'undefined' ? window.location?.pathname : '')
  if (!target) return
  if (getLogoutEntryState(target) === 'local') {
    markLogoutEntryConsumed(target)
  }
}

export const SSO_AUTHORIZATION_PATH = /^\/sso\/authorize(?:\/([^/?#]+))?$/
export const ORGANIZATION_SSO_AUTHORIZATION_PATH = /^\/organization\/sso\/authorize(?:\/([^/?#]+))?$/

export const isAuthorizationEntryPath = (path: string) => (
  SSO_AUTHORIZATION_PATH.test(path) || path === '/account/center/bind' ||
  path === '/platform/sso/authorize' || ORGANIZATION_SSO_AUTHORIZATION_PATH.test(path) ||
  path === '/team/invite' || path === '/organization/invite'
)

export const isAuthorizationEntryUrl = (url: Pick<URL, 'pathname' | 'hash'>) => (
  isAuthorizationEntryPath(url.pathname) || isAuthorizationEntryPath(url.hash.slice(1).split(/[?#]/)[0])
)

/** 项目登录与云平台主账号会话独立，登录请求不能回退使用主账号凭证。 */
export const isProjectLoginEntry = () => (
  isProjectStorageEnabled() && isProjectRuntime() && /^#\/login(?:\?|$)/.test(window.location.hash)
)

/**
 * 在目标站点初始化登录请求前结束上一会话，并消费会恢复旧凭证的 URL 参数。
 * 保留退出原因供登录路由清理临时态；同源同路径本地已清理、或同标签页刷新/回退旧退出地址不重复删除新凭证。
 */
export const consumeLogoutLoginEntry = (clearVerification: () => void): boolean => {
  const url = new URL(window.location.href)
  if (isAuthorizationEntryUrl(url)) return false

  const clearRequested = getRouteQueryParam(url, 'clearToken') === 'true'
  const activeLogout = isActiveLogoutLoginReason(getRouteQueryParam(url, LOGIN_REASON_QUERY_KEY))
  const consumedState = getLogoutEntryState(url.pathname)

  // 'local' 仅用于本轮同源本地退出的单次落地去重；首次落地后立刻降级为普通已消费态 '1'，
  // 无论本次 URL 是否携带 clearToken，都确保后续重新登录后再次遇到跨站 clearToken=true 仍正常清理。
  if (consumedState === 'local' && (clearRequested || activeLogout)) {
    if (clearRequested) {
      if (activeLogout) deleteRouteQueryParam(url, APPLICATION_SCOPE_QUERY_KEY)
      for (const key of LOGOUT_AUTH_QUERY_KEYS) deleteRouteQueryParam(url, key)
      window.history.replaceState(window.history.state, '', url.toString())
    }
    markLogoutEntryConsumed(url.pathname)
    return false
  }

  if (!clearRequested && (!activeLogout || consumedState !== null)) return false

  // 项目退出只结束当前项目会话，云平台主账号的 token 继续保留。
  removeToken()
  clearVerification()
  if (activeLogout) deleteRouteQueryParam(url, APPLICATION_SCOPE_QUERY_KEY)
  for (const key of LOGOUT_AUTH_QUERY_KEYS) deleteRouteQueryParam(url, key)
  window.history.replaceState(window.history.state, '', url.toString())
  markLogoutEntryConsumed(url.pathname)
  return true
}
