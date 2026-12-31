import { onBeforeUnmount, ref } from 'vue'
import { TOKEN_KEY } from '@jetlinks-web/constants'
import { useRequest } from '@jetlinks-web/hooks'
import { bindInfoWithoutProjectContext } from '@jetlinks-web-core/api/login'
import { demoteLocalLogoutEntry } from '@jetlinks-web-core/router/login-session'
import { completeLoginNavigation } from '@jetlinks-web-core/router/login-transition'
import {
  createSsoAttemptId,
  getApplicationSsoLoginUrl,
  markNonScanRootToken,
  resolveSsoPopupToken,
  startSsoPopupLogin,
  type SsoPopupLoginHandle,
} from '@jetlinks-web-core/utils/application-sso'
import {
  captureProjectStorageTokens,
  saveLoginTargetBaseline,
} from '@jetlinks-web-core/utils/application-access'
import {
  APPLICATION_SCOPE_QUERY_KEY,
  PROJECT_APPLICATION_SCOPE,
} from '@jetlinks-web-core/utils/application-scope'
import { getProjectIdFromPathname } from '@jetlinks-web-core/utils/project-path'
import { createCurrentRuntimeHref, getLegacyApplicationPathCode } from '@jetlinks-web-core/utils/project-runtime'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import {
  getProjectStorage,
  getProjectStorageKey,
  isProjectStorageEnabled,
  setProjectStorage,
} from '@jetlinks-web-core/utils/project-storage'
import { getToken, LocalStore, setToken } from '@jetlinks-web-core/utils/shared/storage'
import {
  captureLoginWriteTargetSnapshot,
  hasLoginWriteTargetChanged,
  resolveLoginWriteTargets,
  toDefaultLoginSuccessHref,
} from '../utils/redirect'

export interface SsoBinding {
  id: string
  name?: string
  provider?: string
  logoUrl?: string
  config?: Record<string, any>
  [key: string]: any
}

const BASE_API_PATH = import.meta.env.VITE_APP_BASE_API

/**
 * SSO 登录入口。
 *
 * `bindInfo` 提供登录页入口：有 appId 的公众号扫码，其它应用打开 SSO 登录页。
 * 两类入口共用一次请求，避免同一个公众号被渲染两次。
 */
export const useSsoLogin = () => {
  const bindings = ref<SsoBinding[]>([])
  const hasLoaded = ref(false)
  let activePopup: SsoPopupLoginHandle | null = null

  const { run: loadBindings } = useRequest(bindInfoWithoutProjectContext, {
    immediate: false,
    onSuccess: (res) => {
      bindings.value = Array.isArray(res?.result) ? res.result : []
    },
  })

  const openSsoLogin = (item: SsoBinding) => {
    if (!item?.id) {
      return
    }

    activePopup?.stop()
    activePopup = null

    const attemptId = createSsoAttemptId()
    const storageEnabled = isProjectStorageEnabled()
    const writeTargets = resolveLoginWriteTargets()
    const writeTargetSnapshot = captureLoginWriteTargetSnapshot(writeTargets)
    const initialTargetTokens = typeof captureProjectStorageTokens === 'function'
      ? captureProjectStorageTokens()
      : undefined
    const projectId = storageEnabled && typeof getProjectIdFromPathname === 'function'
      ? getProjectIdFromPathname()
      : ''
    // 独立模块沿用项目或根会话，仅业务应用按应用 ID 单独存储。
    const targetAppId = writeTargets.entry.type === 'application' && writeTargets.entry.kind !== 'module'
      ? writeTargets.entry.applicationId
      : ''
    const entryStorageKey = storageEnabled
      ? (targetAppId
          ? getProjectStorageKey(targetAppId)
          : (projectId ? getProjectStorageKey(projectId) : undefined))
      : undefined
    // 弹窗回调地址由 createCurrentRuntimeHref 生成：在 applicationScope 入口下回调落地于 /app/<id>/，
    // 因此 initialEntryToken 须与目标应用存储对齐，确保弹窗返回的 entryToken 能正确比对。
    const initialEntryToken = storageEnabled && targetAppId
      ? (getProjectStorage(targetAppId)?.token || '')
      : (typeof getToken === 'function' ? (getToken() || '') : '')
    const initialGatewayToken = typeof LocalStore?.get === 'function' ? String(LocalStore.get(TOKEN_KEY) || '') : ''
    const allowGatewaySelfWrite = !storageEnabled || (!projectId && !targetAppId)
    const callbackPath = `/sso/authorize/${encodeURIComponent(item.id)}?authorized=1&ssoAttempt=${encodeURIComponent(attemptId)}`
    const callbackHref = typeof createCurrentRuntimeHref === 'function'
      ? createCurrentRuntimeHref(callbackPath)
      : `/#${callbackPath}`
    const callbackUrl = new URL(callbackHref, window.location.origin).href

    // 与重登录弹窗一致：跳走前标记本次不是普通登录，避免回到页面时重复初始化。
    LocalStore.set('onLogin', 'no')
    activePopup = startSsoPopupLogin({
      url: getApplicationSsoLoginUrl(BASE_API_PATH, item.id, { redirect: callbackUrl }),
      attemptId,
      gatewayTokenKey: TOKEN_KEY,
      entryStorageKey,
      onSuccess: (payload) => {
        activePopup = null
        const token = resolveSsoPopupToken(payload, { initialEntryToken, initialGatewayToken })
        if (!token) return
        // 与普通登录共享目标解析与快照校验：拦截入口身份漂移、目标应用/项目会话冲突；
        // 私有化与云根入口与网关共用根 TOKEN_KEY，允许与本次校验通过的 token 一致的网关预写。
        if (hasLoginWriteTargetChanged(writeTargets, writeTargetSnapshot, allowGatewaySelfWrite ? token : undefined)) {
          return
        }
        if (writeTargets.entry.type === 'application' && storageEnabled && targetAppId) {
          const existing = getProjectStorage(targetAppId)
          setProjectStorage(targetAppId, {
            ...existing,
            token,
            apiUrl: existing?.apiUrl || `${window.location.origin}/api`,
            domain: writeTargets.currentProjectCode || (existing?.domain !== targetAppId ? existing?.domain : undefined),
            scope: targetAppId,
          })
        } else if (writeTargets.currentProjectCode && storageEnabled) {
          const existing = getProjectStorage(writeTargets.currentProjectCode)
          setProjectStorage(writeTargets.currentProjectCode, {
            ...existing,
            token,
            apiUrl: existing?.apiUrl || `${window.location.origin}/api`,
            domain: existing?.domain || writeTargets.currentProjectCode,
            scope: undefined,
          })
        }
        if (allowGatewaySelfWrite) markNonScanRootToken(token)
        setToken(token)
        const baselineSaved = typeof saveLoginTargetBaseline === 'function'
          ? saveLoginTargetBaseline(token, initialTargetTokens)
          : true
        demoteLocalLogoutEntry()
        completeLoginNavigation()
        const landingPath = !baselineSaved && writeTargets.entry.type !== 'application'
          ? `/?${APPLICATION_SCOPE_QUERY_KEY}=${encodeURIComponent(PROJECT_APPLICATION_SCOPE)}`
          : '/'
        const legacyPrivatePath = isPrivateDeployment() && typeof getLegacyApplicationPathCode === 'function'
          ? getLegacyApplicationPathCode()
          : ''
        window.location.href = legacyPrivatePath
          ? `${window.location.pathname}#${landingPath}`
          : (typeof createCurrentRuntimeHref === 'function'
            ? createCurrentRuntimeHref(landingPath)
            : toDefaultLoginSuccessHref())
      },
      onCancel: () => {
        activePopup = null
      },
    })
  }

  const ensureLoaded = () => {
    if (hasLoaded.value) {
      return
    }

    hasLoaded.value = true
    loadBindings()
  }

  onBeforeUnmount(() => {
    activePopup?.stop()
    activePopup = null
  })

  return {
    bindings,
    ensureLoaded,
    openSsoLogin,
  }
}
