import type { Router } from 'vue-router'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import {
  createProjectRuntimeHref,
  getApplicationRuntimeEntry,
  getProjectCodeFromLocation,
  getProjectCodeFromPathname,
  getProjectIdFromPathname,
  getProjectRuntimeConfig,
} from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage, isProjectStorageEnabled } from '@jetlinks-web-core/utils/project-storage'
import { getToken } from '@jetlinks-web-core/utils/shared/storage'

const LOGIN_REDIRECT_STORAGE_KEY = 'saas-manager-ui:login-redirect'
const LOGIN_REDIRECT_OWNER_KEY = 'saas-manager-ui:login-redirect-owner'
const LOGIN_REDIRECT_TARGET_KEY = 'saas-manager-ui:login-redirect-target'
const LOGIN_IDENTITY_STORAGE_KEY = 'identity'
const DEVICE_SCAN_TOKEN_STORAGE_KEY = 't'
const WECHAT_APP_ID_STORAGE_KEY = 'wechatAppId'

type RedirectValue = string | null | undefined | (string | null)[]

const pickRedirectValue = (value?: RedirectValue) => {
  if (Array.isArray(value)) {
    return value.find(item => !!item) || ''
  }

  return value || ''
}

const getPathname = (value: string) => value.split('?')[0].split('#')[0]

const isLoginPath = (value: string) => {
  const pathname = getPathname(value)
  return /^\/login\/*$/i.test(pathname)
}

const isPathnameOnlyRootRedirect = (pathname: string, hashPath: string) => {
  return pathname !== '/' && (hashPath === '/' || hashPath.startsWith('/?'))
}

export const normalizeLoginRedirect = (value?: RedirectValue) => {
  const raw = pickRedirectValue(value)
  if (!raw) {
    return ''
  }

  const trimmed = raw.trim()
  if (!trimmed || trimmed === '/') {
    return ''
  }

  try {
    const url = new URL(trimmed, window.location.origin)
    if (url.origin !== window.location.origin) {
      return ''
    }

    const hashPath = url.hash.startsWith('#/') ? url.hash.slice(1) : ''
    const routePath = hashPath || url.pathname
    if (isLoginPath(routePath) || routePath.startsWith('//') || url.pathname.startsWith('//')) {
      return ''
    }

    // A path prefix with only the hash root is a deployment shell, not a concrete route intent.
    if (hashPath && isPathnameOnlyRootRedirect(url.pathname, hashPath)) {
      return ''
    }

    if (url.pathname === '/' && hashPath) {
      return hashPath === '/' ? '' : hashPath
    }

    const path = `${url.pathname}${url.search}${url.hash}`
    return path !== '/' ? path : ''
  } catch {
    return ''
  }
}

let memoryLoginRedirect = ''
let memoryLoginRedirectOwner: string | null = null
let memoryLoginRedirectTarget = ''

const safeSessionGet = (key: string): string | null => {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null
  } catch {
    return null
  }
}

const safeSessionSet = (key: string, value: string): boolean => {
  try {
    if (typeof sessionStorage === 'undefined') return false
    sessionStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

const safeSessionRemove = (key: string) => {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key)
  } catch {
    // ignore
  }
}

const safeLocalRemove = (key: string) => {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

export const getLoginRedirectOwner = () => safeSessionGet(LOGIN_REDIRECT_OWNER_KEY) ?? memoryLoginRedirectOwner

export const rememberLoginRedirect = (value?: RedirectValue, ownerUserId?: string | null) => {
  const redirect = normalizeLoginRedirect(value)
  if (!redirect) return
  if (safeSessionSet(LOGIN_REDIRECT_STORAGE_KEY, redirect)) {
    memoryLoginRedirect = ''
  } else {
    memoryLoginRedirect = redirect
  }
  if (ownerUserId) {
    if (safeSessionSet(LOGIN_REDIRECT_OWNER_KEY, ownerUserId)) {
      memoryLoginRedirectOwner = null
    } else {
      memoryLoginRedirectOwner = ownerUserId
    }
  } else {
    memoryLoginRedirectOwner = null
    safeSessionRemove(LOGIN_REDIRECT_OWNER_KEY)
  }
}

export const clearLoginRedirect = () => {
  memoryLoginRedirect = ''
  memoryLoginRedirectOwner = null
  memoryLoginRedirectTarget = ''
  safeSessionRemove(LOGIN_REDIRECT_STORAGE_KEY)
  safeSessionRemove(LOGIN_REDIRECT_OWNER_KEY)
  safeSessionRemove(LOGIN_REDIRECT_TARGET_KEY)
}

/** 只允许紧接登录的目标路径使用菜单兜底，不能改变后续手动导航的 404。 */
export const markLoginRedirect = (href: string, owner?: string | null) => {
  const target = new URL(href, window.location.origin)
  if (target.origin !== window.location.origin) return
  const path = target.hash.slice(1).split('?')[0]
  const marker = new URLSearchParams({ target: `${target.pathname}#${path}` })
  if (owner) marker.set('owner', owner)
  const serialized = marker.toString()
  if (safeSessionSet(LOGIN_REDIRECT_TARGET_KEY, serialized)) {
    memoryLoginRedirectTarget = ''
  } else {
    memoryLoginRedirectTarget = serialized
  }
}

/** 同源使用一次性目标，跨源只传标记，账号归属始终从运行端原标签页读取。 */
export const consumeLoginRedirectNavigation = (path: string, marker: unknown) => {
  const storedTarget = safeSessionGet(LOGIN_REDIRECT_TARGET_KEY) || memoryLoginRedirectTarget
  const pending = new URLSearchParams(storedTarget || '')
  memoryLoginRedirectTarget = ''
  safeSessionRemove(LOGIN_REDIRECT_TARGET_KEY)
  const matches = pending.get('target') === `${window.location.pathname}#${path}`
  if (marker !== '1' && !matches) return
  const owner = matches ? pending.get('owner') : getLoginRedirectOwner()
  clearLoginRedirect()
  return { owner }
}

/**
 * 清理只服务于当前登录尝试的缓存。
 *
 * 主动退出不能把上一账号的回跳地址、设备扫码参数或微信应用信息带给下一次登录。
 */
export const clearLoginTransientState = () => {
  clearLoginRedirect()
  safeSessionRemove(LOGIN_IDENTITY_STORAGE_KEY)
  safeLocalRemove(DEVICE_SCAN_TOKEN_STORAGE_KEY)
  safeLocalRemove(WECHAT_APP_ID_STORAGE_KEY)
}

/** SaaS/云端按项目路径隔离存储；跨项目历史回跳地址在目标路径下无对应 token，不可直接恢复。私有化共用单 token 不受限。 */
const isCompatibleRedirectEntry = (redirect: string) => {
  if (!redirect || !redirect.includes('#/') || !isProjectStorageEnabled()) {
    return true
  }

  try {
    const targetUrl = new URL(redirect, window.location.origin)
    return getProjectIdFromPathname(targetUrl.pathname) === getProjectIdFromPathname(window.location.pathname)
  } catch {
    return false
  }
}

/** 回跳只消费一次。无归属的扫码等冷启动入口仍可在首次登录后恢复。 */
export const takeLoginRedirect = (
  value?: RedirectValue,
  { currentUserId, ignoreRedirect }: { currentUserId?: string; ignoreRedirect?: boolean } = {},
) => {
  const owner = getLoginRedirectOwner()
  const stored = safeSessionGet(LOGIN_REDIRECT_STORAGE_KEY) || memoryLoginRedirect
  clearLoginRedirect()
  if (ignoreRedirect || (owner && owner !== currentUserId)) {
    // 移动端还有独立的扫码兜底，换号时也不能继续使用旧扫码参数。
    safeLocalRemove(DEVICE_SCAN_TOKEN_STORAGE_KEY)
    return ''
  }
  const candidate = normalizeLoginRedirect(value) || normalizeLoginRedirect(stored)
  return isCompatibleRedirectEntry(candidate) ? candidate : ''
}

export const toHashHref = (path: string) => `/#${path.startsWith('/') ? path : `/${path}`}`

export const toRuntimeHashHref = (path: string) => {
  const runtimeConfig = getProjectRuntimeConfig()

  return isPrivateDeployment() || runtimeConfig.fixedProject
    ? createProjectRuntimeHref(runtimeConfig.projectCode, path)
    : toHashHref(path)
}

export const canUsePlatformEntry = (router: Router) => {
  if (!router?.hasRoute('saas-admin')) return false
  const { fixedProject, projectCode } = getProjectRuntimeConfig()
  return !fixedProject && !projectCode
}

export const toLoginRedirectHref = (redirect: string) => {
  if (!redirect) return ''
  return redirect.includes('#/') ? redirect : toRuntimeHashHref(redirect)
}

export const toDefaultLoginSuccessHref = () => toRuntimeHashHref('/')

// 历史本名可能含 @。后缀只提供候选项目域，应用准入仍由成员接口确认。
export const resolveCandidateProjectCode = (username = '') => {
  const at = username.lastIndexOf('@')
  const suffix = at > 0 ? username.slice(at + 1).trim() : ''
  return suffix.includes('.') ? '' : suffix
}

export interface LoginWriteTargets {
  entry: ReturnType<typeof getApplicationRuntimeEntry>
  currentProjectCode: string
  candidateProjectCode: string
  switchProject: boolean
  /** 本次登录成功后实际会被写入 token 的项目/应用存储 ID（私有化下为空数组）。 */
  storageIds: string[]
  /** 非跨项目登录时还会调用 setToken(token) 写入当前入口存储。 */
  writesCurrentToken: boolean
  /** 用于校验提交与写入期间入口解析结果是否漂移。 */
  username?: string
}

export interface LoginWriteTargetSnapshot {
  currentToken?: string
  storageTokens: Array<[string, string | undefined]>
}

/** 登录提交前与登录成功写入共享同一目标解析逻辑，避免应用登录误判独立项目会话或漏检目标应用存储。 */
export const resolveLoginWriteTargets = (username?: string): LoginWriteTargets => {
  const entry: ReturnType<typeof getApplicationRuntimeEntry> = typeof getApplicationRuntimeEntry === 'function'
    ? getApplicationRuntimeEntry()
    : { type: 'project' }
  const currentProjectCode = (typeof getProjectCodeFromLocation === 'function' ? getProjectCodeFromLocation() : '')
    || (typeof getProjectCodeFromPathname === 'function' ? getProjectCodeFromPathname() : '')
  const storageEnabled = isProjectStorageEnabled()
  const candidateProjectCode = storageEnabled ? resolveCandidateProjectCode(username) : ''
  const isLegacyBusinessApp = entry.type === 'application' && entry.kind !== 'module'
  const switchProject = Boolean(!isLegacyBusinessApp && entry.type !== 'application' && candidateProjectCode && candidateProjectCode !== currentProjectCode)
  const storageIds: string[] = []
  if (storageEnabled) {
    if (isLegacyBusinessApp && entry.applicationId) {
      storageIds.push(entry.applicationId)
    } else if (switchProject) {
      storageIds.push(candidateProjectCode)
    } else if (currentProjectCode) {
      storageIds.push(currentProjectCode)
    }
  }
  return {
    entry,
    currentProjectCode,
    candidateProjectCode,
    switchProject,
    storageIds,
    writesCurrentToken: !switchProject,
    username,
  }
}

export const haveLoginWriteTargetsChanged = (
  initial: LoginWriteTargets,
  current: LoginWriteTargets,
): boolean => (
  initial.entry.type !== current.entry.type
  || initial.entry.kind !== current.entry.kind
  || initial.entry.applicationId !== current.entry.applicationId
  || initial.currentProjectCode !== current.currentProjectCode
  || initial.candidateProjectCode !== current.candidateProjectCode
  || initial.switchProject !== current.switchProject
  || initial.writesCurrentToken !== current.writesCurrentToken
  || initial.storageIds.length !== current.storageIds.length
  || initial.storageIds.some((id, index) => id !== current.storageIds[index])
)

export const captureLoginWriteTargetSnapshot = (targets: LoginWriteTargets): LoginWriteTargetSnapshot => ({
  currentToken: targets.writesCurrentToken ? (getToken() || undefined) : undefined,
  storageTokens: targets.storageIds.map(id => [id, getProjectStorage(id)?.token || undefined]),
})

export const hasLoginWriteTargetChanged = (
  targets: LoginWriteTargets,
  snapshot: LoginWriteTargetSnapshot,
  incomingToken?: string,
): boolean => {
  if (haveLoginWriteTargetsChanged(targets, resolveLoginWriteTargets(targets.username))) {
    return true
  }
  if (targets.writesCurrentToken) {
    const current = getToken() || undefined
    if (current && current !== snapshot.currentToken && (!incomingToken || current !== incomingToken)) {
      return true
    }
  }
  for (const [id, initialToken] of snapshot.storageTokens) {
    const latest = getProjectStorage(id)?.token || undefined
    if (latest && latest !== initialToken && (!incomingToken || latest !== incomingToken)) {
      return true
    }
  }
  return false
}
