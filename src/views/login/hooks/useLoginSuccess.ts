import { useRoute, useRouter } from 'vue-router'
import { getToken, setToken } from '@jetlinks-web/utils'
import i18n from '@jetlinks-web-core/locales'
import { onlyMessage } from '@jetlinks-web-core/utils/shared/feedback'
import { isActiveLogoutLoginReason } from '@jetlinks-web-core/router/login-navigation'
import { demoteLocalLogoutEntry } from '@jetlinks-web-core/router/login-session'
import { completeLoginNavigation } from '@jetlinks-web-core/router/login-transition'
import { markNonScanRootToken } from '@jetlinks-web-core/utils/application-sso'
import { getInitSet } from '@jetlinks-web-core/api/login'
import {useAuthStore, useBusinessApplicationStore, useMenuStore, useUserStore} from '@jetlinks-web-core/store'
import {
  canUsePlatformEntry,
  clearLoginRedirect,
  hasLoginWriteTargetChanged,
  haveLoginWriteTargetsChanged,
  markLoginRedirect,
  resolveLoginWriteTargets,
  takeLoginRedirect,
  toDefaultLoginSuccessHref,
  toLoginRedirectHref,
  toRuntimeHashHref,
  type LoginWriteTargetSnapshot,
  type LoginWriteTargets,
} from '../utils/redirect'
import { getProjectStorage, isProjectStorageEnabled, setProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import {
  captureProjectStorageTokens,
  saveLoginTargetBaseline,
  type ProjectTokenBaseline,
} from '@jetlinks-web-core/utils/application-access'
import {
  createApplicationRuntimeHref,
  createModuleAppRuntimeHref,
  createProjectRuntimeHref,
  getApplicationRuntimeEntry,
  getLegacyApplicationPathCode,
  getProjectCodeFromLocation,
  getProjectCodeFromPathname,
  isCloudTenantRuntime,
} from '@jetlinks-web-core/utils/project-runtime'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import {
  ApplicationEntryUnavailableError,
  APPLICATION_SCOPE_QUERY_KEY,
  PROJECT_APPLICATION_SCOPE,
} from '@jetlinks-web-core/utils/application-scope'
import { isBusinessApplicationRuntime } from '@jetlinks-web-core/utils/business-application-runtime'
import {
  DefaultApplicationEntryError,
  enterDefaultApplication,
  initializeBusinessApplicationEntry,
  resolveDefaultApplicationEntry,
} from '@jetlinks-web-core/router/default-entry'

interface LoginWriteState {
  targets: LoginWriteTargets
  snapshot?: LoginWriteTargetSnapshot
  allowMatchingIncomingToken?: boolean
  initialTargetTokens?: ProjectTokenBaseline
}

interface LoginSuccessOptions {
  afterStoreInit?: () => Promise<void> | void
  resolveFallbackPath?: () => Promise<string> | string
  redirectTo?: string
  username?: string
  /** 返回 false 表示本次登录尝试已失效（如组件卸载或被取代），必须立即中止后续写入与导航。 */
  shouldContinue?: () => boolean
  /** 提交时确定的写入目标及快照，用于拦截在途期间入口身份或目标会话漂移。 */
  writeTargets?: LoginWriteTargets
  writeTargetSnapshot?: LoginWriteTargetSnapshot
  allowMatchingIncomingToken?: boolean
  initialTargetTokens?: ProjectTokenBaseline
}

interface LoginSuccessHookOptions {
  shouldContinue?: () => boolean
  getExpectedWriteState?: () => LoginWriteState | undefined
}

export function useLoginSuccess(hookOptions?: LoginSuccessHookOptions) {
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

  const handleLoginSuccess = async (token: string, options?: LoginSuccessOptions): Promise<boolean> => {
    const liveTargets = resolveLoginWriteTargets(options?.username)
    const expectedWriteState: LoginWriteState | undefined = options?.writeTargets
      ? {
          targets: options.writeTargets,
          snapshot: options.writeTargetSnapshot,
          allowMatchingIncomingToken: options.allowMatchingIncomingToken,
          initialTargetTokens: options.initialTargetTokens,
        }
      : hookOptions?.getExpectedWriteState?.()
    // 在任何异步初始化（userStore.init / getUserInfo / 应用名单）之前固定全量项目目标快照，
    // 防止在途期间其他标签页新建的应用会话被后续默认应用预检误当成初始基线而覆盖。
    const initialTargetTokens = options?.initialTargetTokens
      ?? expectedWriteState?.initialTargetTokens
      ?? (typeof captureProjectStorageTokens === 'function' ? captureProjectStorageTokens() : undefined)

    if (expectedWriteState) {
      if (haveLoginWriteTargetsChanged(expectedWriteState.targets, liveTargets)) return false
      if (
        expectedWriteState.snapshot
        && hasLoginWriteTargetChanged(
          expectedWriteState.targets,
          expectedWriteState.snapshot,
          expectedWriteState.allowMatchingIncomingToken ? token : undefined,
        )
      ) {
        return false
      }
    }

    const targets = expectedWriteState?.targets ?? liveTargets
    const { entry, currentProjectCode, candidateProjectCode: code, switchProject } = targets
    const targetTokensMatch = () => {
      if (targets.writesCurrentToken && getToken() !== token) return false
      return targets.storageIds.every(id => getProjectStorage(id)?.token === token)
    }
    const canProceed = (requireTokenMatch = true) => {
      if (hookOptions?.shouldContinue && !hookOptions.shouldContinue()) return false
      if (options?.shouldContinue && !options.shouldContinue()) return false
      if (requireTokenMatch && !targetTokensMatch()) return false
      return true
    }

    if (!canProceed(false)) return false

    const isModuleAppEntry = entry.type === 'application' && entry.kind === 'module'
    const isLegacyBusinessAppEntry = entry.type === 'application' && !isModuleAppEntry
    if (isLegacyBusinessAppEntry && isProjectStorageEnabled()) {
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
    if (!switchProject) {
      const writesRootToken = !isProjectStorageEnabled() || (!currentProjectCode && entry.type !== 'application')
      if (writesRootToken) markNonScanRootToken(token)
      setToken(token)
    }
    // 新会话已建立，立即作废上一会话可能排队的异步 jumpLogin 调度，并结束本入口一次性本地退出去重标记。
    demoteLocalLogoutEntry()
    completeLoginNavigation()
    await userStore.init()
    if (!canProceed()) return false
    await menuStore.init()
    if (!canProceed()) return false
    await authStore.init()
    if (!canProceed()) return false
    const businessApplicationStore = useBusinessApplicationStore()
    businessApplicationStore.init()

    localStorage.removeItem('pFrom') // 清除来源地址

    if (options?.afterStoreInit) {
      await options.afterStoreInit()
      if (!canProceed()) return false
    }

    // 跨项目登录先建立目标 URL 上下文，身份判断交给目标项目的会话启动；
    // 跨文档跳转前保存提交时捕获的目标应用指纹基线；若持久化通道均不可用，显式停留在项目入口避免盲目覆盖目标应用会话。
    if (switchProject) {
      if (!canProceed()) return false
      const baselineSaved = typeof saveLoginTargetBaseline === 'function'
        ? saveLoginTargetBaseline(token, initialTargetTokens)
        : true
      clearLoginRedirect()
      const projectPath = baselineSaved
        ? '/'
        : `/?${APPLICATION_SCOPE_QUERY_KEY}=${encodeURIComponent(PROJECT_APPLICATION_SCOPE)}`
      window.location.href = createProjectRuntimeHref(code, projectPath)
      return true
    }

    let navigationCommitted = false
    const isDefaultEntryCurrent = () => (navigationCommitted ? targetTokensMatch() : canProceed())
    let loginRedirect: string
    let resolvedApplicationId: string | undefined = entry.type === 'application' ? entry.applicationId : undefined
    try {
      if (isBusinessApplicationRuntime() && !isModuleAppEntry) initializeBusinessApplicationEntry()
      await userStore.getUserInfo()
      if (!canProceed()) return false
      // 私有化根部署旧单段应用链接（如 /alpha/#/login）在离开原 pathname 前必须等待名单确认，避免导航至 /#/ 后丢失应用身份。
      if (
        !resolvedApplicationId
        && isPrivateDeployment()
        && isBusinessApplicationRuntime()
        && typeof getLegacyApplicationPathCode === 'function'
        && getLegacyApplicationPathCode()
        && !businessApplicationStore.initialized
        && typeof businessApplicationStore.initialize === 'function'
      ) {
        await businessApplicationStore.initialize()
        if (!canProceed()) return false
      }
      if (
        !resolvedApplicationId
        && businessApplicationStore.initialized
        && businessApplicationStore.menuApplicationId
        && businessApplicationStore.currentApplication?.runtimeType === 'application'
      ) {
        resolvedApplicationId = businessApplicationStore.menuApplicationId
      }
      if (isLegacyBusinessAppEntry && businessApplicationStore.menuApplicationId !== entry.applicationId) {
        throw new ApplicationEntryUnavailableError()
      }
      if (!resolvedApplicationId && isCloudTenantRuntime() && canUsePlatformEntry(router)) {
        await userStore.resolvePlatformAdmin()
        if (!canProceed()) return false
      }
      // 身份确认后立即消费，默认应用、项目和外部回调优先，均不遗留回跳。
      loginRedirect = takeLoginRedirect(route.query.redirect, {
        currentUserId: userStore.userInfo?.id,
        ignoreRedirect: isActiveLogoutLoginReason(route.query.reason),
      })
      if (!resolvedApplicationId) {
        if (!canProceed()) return false
        const defaultEntryStatus = typeof resolveDefaultApplicationEntry === 'function'
          ? await resolveDefaultApplicationEntry({
            isCurrent: isDefaultEntryCurrent,
            initialTargetTokens,
            claimConflictNotification: true,
          })
          : ((await enterDefaultApplication({ isCurrent: isDefaultEntryCurrent, initialTargetTokens })) ? 'entered' : 'skipped')
        if (defaultEntryStatus === 'entered') return true
        if (defaultEntryStatus === 'aborted') return false
        if (defaultEntryStatus === 'target-conflict') {
          onlyMessage(i18n.global.t('components.BusinessApplicationSwitcher.sessionConflict'), 'warning')
          if (typeof saveLoginTargetBaseline === 'function') {
            saveLoginTargetBaseline(token, initialTargetTokens)
          }
          navigationCommitted = true
          window.location.href = isBusinessApplicationRuntime()
            ? createProjectRuntimeHref(currentProjectCode)
            : toDefaultLoginSuccessHref()
          return false
        }
      }
      if (!canProceed()) return false
    } catch (error) {
      if (!canProceed()) return false
      if (!(error instanceof DefaultApplicationEntryError || error instanceof ApplicationEntryUnavailableError)) throw error
      clearLoginRedirect()
      window.location.href = resolvedApplicationId
        ? createApplicationRuntimeHref(resolvedApplicationId, '/403')
        : createProjectRuntimeHref(currentProjectCode, '/403')
      return true
    }

    if (resolvedApplicationId) {
      // 旧回跳可能自带项目路径，只恢复业务路由，入口始终使用本次指定或旧链接确认的应用。
      const path = loginRedirect.includes('#/') ? loginRedirect.slice(loginRedirect.indexOf('#/') + 1) : loginRedirect
      const href = isModuleAppEntry
        ? createModuleAppRuntimeHref(resolvedApplicationId, path || '/', currentProjectCode)
        : createApplicationRuntimeHref(resolvedApplicationId, path || '/')
      if (loginRedirect) markLoginRedirect(href, userStore.userInfo?.id)
      window.location.href = href
      return true
    }

    if (options?.redirectTo) {
      window.location.href = options.redirectTo
      return true
    }

    const redirectUrl = route.params.query
    if (typeof redirectUrl === 'string' && redirectUrl) {
      const has = redirectUrl.indexOf('?') === -1
      window.location.href = `${redirectUrl}${has ? '' : '?'}token=${token}`
      return true
    }

    const commitProjectNavigation = (targetHref: string) => {
      if (typeof saveLoginTargetBaseline === 'function') {
        saveLoginTargetBaseline(token, initialTargetTokens)
      }
      navigationCommitted = true
      window.location.href = targetHref
      return true
    }

    const href = loginRedirect && !loginRedirect.includes('#/') && isBusinessApplicationRuntime()
      ? createProjectRuntimeHref(currentProjectCode, loginRedirect)
      : toLoginRedirectHref(loginRedirect)
    if (href) {
      markLoginRedirect(href, userStore.userInfo?.id)
      return commitProjectNavigation(href)
    }

    const scanToken = localStorage.getItem('t')
    if (isMobile() && scanToken) {
      localStorage.removeItem('t')
      return commitProjectNavigation(toRuntimeHashHref(`/device-asset/scan?t=${encodeURIComponent(scanToken)}`))
    }

    // 超管在初始化配置为空时先进入初始化页，避免落到没有任何菜单的空首页。
    if (userStore.isSuperAdmin) {
      const initResp = await getInitSet()
      if (!canProceed()) return false
      if (initResp.success && !initResp.result?.length) {
        return commitProjectNavigation(toRuntimeHashHref('/init-home'))
      }
    }

    if (!canProceed()) return false
    return commitProjectNavigation(isBusinessApplicationRuntime()
      ? createProjectRuntimeHref(currentProjectCode)
      : toDefaultLoginSuccessHref())
  }

  return {
    handleLoginSuccess,
  }
}
