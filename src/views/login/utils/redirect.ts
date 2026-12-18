import type { Router } from 'vue-router'
import {
  createProjectRuntimeHref,
  getProjectRuntimeConfig,
} from '@jetlinks-web-core/utils/project-runtime'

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

export const getLoginRedirectOwner = () => sessionStorage.getItem(LOGIN_REDIRECT_OWNER_KEY)

export const rememberLoginRedirect = (value?: RedirectValue, ownerUserId?: string | null) => {
  const redirect = normalizeLoginRedirect(value)
  if (!redirect) return
  sessionStorage.setItem(LOGIN_REDIRECT_STORAGE_KEY, redirect)
  if (ownerUserId) sessionStorage.setItem(LOGIN_REDIRECT_OWNER_KEY, ownerUserId)
  else sessionStorage.removeItem(LOGIN_REDIRECT_OWNER_KEY)
}

export const clearLoginRedirect = () => {
  sessionStorage.removeItem(LOGIN_REDIRECT_STORAGE_KEY)
  sessionStorage.removeItem(LOGIN_REDIRECT_OWNER_KEY)
  sessionStorage.removeItem(LOGIN_REDIRECT_TARGET_KEY)
}

/** 只允许紧接登录的目标路径使用菜单兜底，不能改变后续手动导航的 404。 */
export const markLoginRedirect = (href: string, owner?: string | null) => {
  const target = new URL(href, window.location.origin)
  if (target.origin !== window.location.origin) return
  const path = target.hash.slice(1).split('?')[0]
  const marker = new URLSearchParams({ target: `${target.pathname}#${path}` })
  if (owner) marker.set('owner', owner)
  sessionStorage.setItem(LOGIN_REDIRECT_TARGET_KEY, marker.toString())
}

/** 同源使用一次性目标，跨源只传标记，账号归属始终从运行端原标签页读取。 */
export const consumeLoginRedirectNavigation = (path: string, marker: unknown) => {
  const pending = new URLSearchParams(sessionStorage.getItem(LOGIN_REDIRECT_TARGET_KEY) || '')
  sessionStorage.removeItem(LOGIN_REDIRECT_TARGET_KEY)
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
  sessionStorage.removeItem(LOGIN_IDENTITY_STORAGE_KEY)
  localStorage.removeItem(DEVICE_SCAN_TOKEN_STORAGE_KEY)
  localStorage.removeItem(WECHAT_APP_ID_STORAGE_KEY)
}

/** 回跳只消费一次。无归属的扫码等冷启动入口仍可在首次登录后恢复。 */
export const takeLoginRedirect = (
  value?: RedirectValue,
  { currentUserId, ignoreRedirect }: { currentUserId?: string; ignoreRedirect?: boolean } = {},
) => {
  const owner = getLoginRedirectOwner()
  const stored = sessionStorage.getItem(LOGIN_REDIRECT_STORAGE_KEY)
  clearLoginRedirect()
  if (ignoreRedirect || (owner && owner !== currentUserId)) {
    // 移动端还有独立的扫码兜底，换号时也不能继续使用旧扫码参数。
    localStorage.removeItem(DEVICE_SCAN_TOKEN_STORAGE_KEY)
    return ''
  }
  return normalizeLoginRedirect(value) || normalizeLoginRedirect(stored)
}

export const toHashHref = (path: string) => `/#${path.startsWith('/') ? path : `/${path}`}`

export const toRuntimeHashHref = (path: string) => {
  const runtimeConfig = getProjectRuntimeConfig()

  return runtimeConfig.fixedProject
    ? createProjectRuntimeHref(runtimeConfig.projectCode, path)
    : toHashHref(path)
}

export const canUsePlatformEntry = (router: Router) => {
  if (!router?.hasRoute('saas-admin')) return false
  const { fixedProject, projectCode } = getProjectRuntimeConfig()
  return !fixedProject && !projectCode
}

export const toLoginRedirectHref = (redirect: string, isPlatformAdmin: boolean) => {
  if (!redirect || (isPlatformAdmin && /^\/console(?:[/?#]|$)/i.test(redirect))) return ''
  return redirect.includes('#/') ? redirect : toRuntimeHashHref(redirect)
}

export const toDefaultLoginSuccessHref = (isPlatformAdmin = false) => (
  toRuntimeHashHref(isPlatformAdmin && !getProjectRuntimeConfig().fixedProject ? '/admin' : '/')
)
