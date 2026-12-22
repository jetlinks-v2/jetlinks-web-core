import type { LocationQuery, RouteParams } from 'vue-router'
import { TOKEN_KEY } from '@jetlinks-web/constants'
import { LocalStore, setToken } from '@jetlinks-web/utils'
import { SSO_AUTHORIZATION_PATH } from '@jetlinks-web-core/router/login-session'
import { getApplicationSsoLoginUrl } from '@jetlinks-web-core/utils/application-sso'
import { getProjectCodeFromPathname, parseRuntimePathEntry } from '@jetlinks-web-core/utils/project-path'
import { createProjectRuntimeHref, getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage, isProjectStorageEnabled, setProjectStorage } from '@jetlinks-web-core/utils/project-storage'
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
      redirect.href = new URL(createProjectRuntimeHref(projectCode, callback), current.origin).href
    }
  }
  return {
    projectCode, appId, appProvider: param('appProvider'), bindCode: param('code'),
    authorized: param('authorized') === '1',
    error: param('message') || param('errorCode') || param('error'),
    redirect: redirect?.href || '', next: returnUrl(param('next'), current)?.href || '',
    login: createProjectRuntimeHref(projectCode, '/login'),
  }
}

type Entry = ReturnType<typeof readEntry>

export function startAuthorization(entry: Entry) {
  const params = new URLSearchParams({ authorized: '1' })
  const next = entry.next || entry.redirect
  if (next) params.set('next', next)
  const path = createProjectRuntimeHref(entry.projectCode, `/sso/authorize/${encodeURIComponent(entry.appId)}?${params}`)
  const callback = new URL(path, window.location.origin)
  return getApplicationSsoLoginUrl(getRequestBaseApi().replace(/\/+$/, ''), entry.appId, { redirect: callback.href })
}

const validToken = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export function sessionToken(projectCode: string) {
  return validToken(getProjectStorage(projectCode)?.token) || validToken(LocalStore.get(TOKEN_KEY))
}

function saveSession(projectCode: string, token: string) {
  if (projectCode) {
    const existing = getProjectStorage(projectCode)
    setProjectStorage(projectCode, { ...existing, domain: projectCode, apiUrl: existing?.apiUrl || getBaseApi(), token })
  }
  setToken(token)
}

export function completeAuthorization(entry: Entry) {
  if (entry.error || !entry.authorized || !entry.appId) return
  const token = sessionToken(entry.projectCode)
  if (!token) return
  if (entry.projectCode && !validToken(getProjectStorage(entry.projectCode)?.token)) saveSession(entry.projectCode, token)
  return entry.next || createProjectRuntimeHref(entry.projectCode, '/')
}

export function finishBinding(entry: Entry, token: string, loggedIn = true) {
  if (loggedIn || (entry.projectCode && !getProjectStorage(entry.projectCode)?.token)) saveSession(entry.projectCode, token)
  return entry.redirect || entry.next || createProjectRuntimeHref(entry.projectCode, '/')
}
