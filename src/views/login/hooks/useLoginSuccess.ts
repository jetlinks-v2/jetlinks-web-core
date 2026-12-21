import { useRoute, useRouter } from 'vue-router'
import { getToken, setToken } from '@jetlinks-web/utils'
import { isActiveLogoutLoginReason } from '@jetlinks-web-core/router/login-navigation'
import { getInitSet } from '@jetlinks-web-core/api/login'
import {useAuthStore, useBusinessApplicationStore, useMenuStore, useUserStore} from '@jetlinks-web-core/store'
import {
  canUsePlatformEntry,
  clearLoginRedirect,
  markLoginRedirect,
  takeLoginRedirect,
  toDefaultLoginSuccessHref,
  toLoginRedirectHref,
  toRuntimeHashHref,
} from '../utils/redirect'
import { getProjectStorage, isProjectStorageEnabled, setProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import {
  createApplicationRuntimeHref,
  createProjectRuntimeHref,
  getApplicationRuntimeEntry,
  getProjectCodeFromLocation,
  getProjectCodeFromPathname,
  isCloudTenantRuntime,
} from '@jetlinks-web-core/utils/project-runtime'
import { ApplicationEntryUnavailableError } from '@jetlinks-web-core/utils/application-scope'
import { isBusinessApplicationRuntime } from '@jetlinks-web-core/utils/business-application-runtime'
import {
  DefaultApplicationEntryError,
  enterDefaultApplication,
  initializeBusinessApplicationEntry,
} from '@jetlinks-web-core/router/default-entry'

interface LoginSuccessOptions {
  afterStoreInit?: () => Promise<void> | void
  resolveFallbackPath?: () => Promise<string> | string
  redirectTo?: string
  username?: string
}

// 历史本名可能含 @。后缀只提供候选项目域，应用准入仍由成员接口确认。
const resolveCandidateProjectCode = (username = '') => {
  const at = username.lastIndexOf('@')
  const suffix = at > 0 ? username.slice(at + 1).trim() : ''
  return suffix.includes('.') ? '' : suffix
}

export function useLoginSuccess() {
  const route = useRoute()
  const router = useRouter()
  const userStore = useUserStore()
  const menuStore = useMenuStore()
  const authStore = useAuthStore()

  const isMobile = () => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return false
    }

    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
      || window.innerWidth < 768
  }

  const handleLoginSuccess = async (token: string, options?: LoginSuccessOptions) => {
    const entry = getApplicationRuntimeEntry()
    const currentProjectCode = getProjectCodeFromLocation() || getProjectCodeFromPathname()
    const code = isProjectStorageEnabled() ? resolveCandidateProjectCode(options?.username) : ''
    const switchProject = entry.type !== 'application' && code && code !== currentProjectCode

    if (entry.type === 'application' && isProjectStorageEnabled()) {
      const id = entry.applicationId
      const existing = getProjectStorage(id)
      setProjectStorage(id, {
        ...existing,
        token,
        apiUrl: existing?.apiUrl || location.origin + '/api',
        domain: code || (existing?.domain !== id ? existing?.domain : undefined),
        scope: id,
      })
    } else if (switchProject) {
      setProjectStorage(code, { domain: code, apiUrl: location.origin + '/api', token })
    } else if (currentProjectCode && isProjectStorageEnabled()) {
      const existing = getProjectStorage(currentProjectCode)
      setProjectStorage(currentProjectCode, {
        ...existing,
        token,
        apiUrl: existing?.apiUrl || location.origin + '/api',
        domain: existing?.domain || currentProjectCode,
        scope: undefined,
      })
    }
    // 跨项目登录不覆盖来源项目或云平台主账号凭证。
    if (!switchProject) setToken(token)
    await userStore.init()
    await menuStore.init()
    await authStore.init()
    const businessApplicationStore = useBusinessApplicationStore()
    businessApplicationStore.init()

    localStorage.removeItem('pFrom') // 清除来源地址

    if (options?.afterStoreInit) {
      await options.afterStoreInit()
    }

    // 跨项目登录先建立目标 URL 上下文，身份判断交给目标项目的会话启动。
    if (switchProject) {
      clearLoginRedirect()
      window.location.href = createProjectRuntimeHref(code)
      return
    }

    let loginRedirect: string
    try {
      if (isBusinessApplicationRuntime()) initializeBusinessApplicationEntry()
      await userStore.getUserInfo()
      if (entry.type === 'application' && businessApplicationStore.menuApplicationId !== entry.applicationId) {
        throw new ApplicationEntryUnavailableError()
      }
      if (entry.type !== 'application' && isCloudTenantRuntime() && canUsePlatformEntry(router)) {
        await userStore.resolvePlatformAdmin()
        if (getToken() !== token) return
      }
      // 身份确认后立即消费，默认应用、项目和外部回调优先，均不遗留回跳。
      loginRedirect = takeLoginRedirect(route.query.redirect, {
        currentUserId: userStore.userInfo?.id,
        ignoreRedirect: isActiveLogoutLoginReason(route.query.reason),
      })
      if (entry.type !== 'application' && await enterDefaultApplication()) return
    } catch (error) {
      if (!(error instanceof DefaultApplicationEntryError || error instanceof ApplicationEntryUnavailableError)) throw error
      clearLoginRedirect()
      window.location.href = entry.type === 'application'
        ? createApplicationRuntimeHref(entry.applicationId, '/403')
        : createProjectRuntimeHref(currentProjectCode, '/403')
      return
    }

    if (entry.type === 'application') {
      // 旧回跳可能自带项目路径，只恢复业务路由，入口始终使用本次指定的应用。
      const path = loginRedirect.includes('#/') ? loginRedirect.slice(loginRedirect.indexOf('#/') + 1) : loginRedirect
      const href = createApplicationRuntimeHref(entry.applicationId, path || '/')
      if (loginRedirect) markLoginRedirect(href, userStore.userInfo?.id)
      window.location.href = href
      return
    }

    if (options?.redirectTo) {
      window.location.href = options.redirectTo
      return
    }

    const redirectUrl = route.params.query
    if (typeof redirectUrl === 'string' && redirectUrl) {
      const has = redirectUrl.indexOf('?') === -1
      window.location.href = `${redirectUrl}${has ? '' : '?'}token=${token}`
      return
    }

    const href = loginRedirect && !loginRedirect.includes('#/') && isBusinessApplicationRuntime()
      ? createProjectRuntimeHref(currentProjectCode, loginRedirect)
      : toLoginRedirectHref(loginRedirect)
    if (href) {
      markLoginRedirect(href, userStore.userInfo?.id)
      window.location.href = href
      return
    }

    const scanToken = localStorage.getItem('t')
    if (isMobile() && scanToken) {
      localStorage.removeItem('t')
      window.location.href = toRuntimeHashHref(`/device-asset/scan?t=${encodeURIComponent(scanToken)}`)
      return
    }

    // 超管在初始化配置为空时先进入初始化页，避免落到没有任何菜单的空首页。
    if (userStore.isSuperAdmin) {
      const initResp = await getInitSet()
      if (initResp.success && !initResp.result?.length) {
        window.location.href = toRuntimeHashHref('/init-home')
        return
      }
    }

    window.location.href = isBusinessApplicationRuntime()
      ? createProjectRuntimeHref(currentProjectCode)
      : toDefaultLoginSuccessHref()
  }

  return {
    handleLoginSuccess,
  }
}
