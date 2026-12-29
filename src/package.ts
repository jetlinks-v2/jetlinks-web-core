import { getToken, LocalStore, setToken } from '@jetlinks-web/utils'
import { BASE_API, TOKEN_KEY, TOKEN_KEY_URL } from '@jetlinks-web/constants'
import { crateAxios, getInstance, wsClient, ndJson } from '@jetlinks-web/core'
import { jumpLogin } from '@jetlinks-web-core/router'
import { isProjectLoginEntry } from '@jetlinks-web-core/router/login-session'
import { isSameAccountReloginSuccessor } from '@jetlinks-web-core/router/login-transition'
import { notification } from 'ant-design-vue'
import { CanceledError, type AxiosError } from 'axios'
import { isSubApp, langKey, PersonalToken, PersonalUrlKey } from '@jetlinks-web-core/utils/consts'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import i18n from '@jetlinks-web-core/locales'
import {
  applyTimeZoneHeader,
  getBaseApi,
  isFromCloud,
  getFromCloudPathName,
  getRequestTenantDomain,
  stripEdgeRequestHeaders,
} from '@jetlinks-web-core/utils/request-context'
import { routerFallback } from '@jetlinks-web-core/utils/navigation'
import { getProjectIdFromLocation } from '@jetlinks-web-core/utils/project-path'
import { getProjectStorage, isProjectStorageEnabled } from '@jetlinks-web-core/utils/project-storage'
import { isAiClientToolSilentRequest } from '@jetlinks-web-core/utils/ai-client-tool-request'
import {
    applyApplicationScopeHeaders,
    getBusinessApplicationScopeId,
    type MenuApplicationScope,
} from '@jetlinks-web-core/utils/application-scope'
import { getApplicationRuntimeEntry, isCloudTenantRuntime } from '@jetlinks-web-core/utils/project-runtime'
import microApp from '@micro-zoe/micro-app'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import { dispatchSocketSubscriptionError } from '@jetlinks-web-core/utils/websocket-subscriptions'
import {
  clearVerifyCacheState,
  getVerifyHeadersCache,
  handleVerifyAndRetry,
  isSilentErrorRequest,
  isVerifyCanceledError,
  resolveApiErrorDescription,
} from '@jetlinks-web-core/utils/api-error-handler'

type PackageRequestConfig = Record<string, any> & {
  headers?: Record<string, any>
  /** 跳过本地项目会话；URL 中的项目标识仍用于请求路由。 */
  projectContext?: false
  /** 入口身份确认请求不使用尚未确认的路径作为租户域名。 */
  tenantDomain?: false
  applicationScope?: MenuApplicationScope
  orgScope?: false | string
  url?: string
  baseURL?: string
  hiddenError?: boolean
  silent?: boolean
  /** 显式由调用方本地降级处理 401，不触发全局登录失效或续登弹窗。 */
  skipTokenExpiration?: boolean
  /** 绑定发起时的会话凭证；实际发送前若当前会话已切换，直接取消请求以免作用于新账号。 */
  expectedToken?: string
  /** 设为 false 时即使经过私有化同账号续登也不允许自动重放（如注销、密码重置）。 */
  allowSameAccountReloginReplay?: boolean
  /** 内部标记：SaaS 项目/应用入口下绕开了当前项目会话（projectContext: false）。 */
  __externalProjectContext?: boolean
}

const getHeaderToken = (headers: unknown): string | undefined => {
  if (!headers || typeof headers !== 'object') return undefined
  const value = typeof (headers as { get?: unknown }).get === 'function'
    ? (headers as { get: (name: string) => unknown }).get(TOKEN_KEY)
    : (headers as Record<string, unknown>)[TOKEN_KEY]
  return typeof value === 'string' && value ? value : undefined
}

type PackageRequestOptions = (config: PackageRequestConfig) => PackageRequestConfig | Record<string, any>

const getProjectContext = () => {
  if (!isProjectStorageEnabled()) return undefined
  const projectId = getProjectIdFromLocation()
  if (!projectId) return undefined
  return { projectId, storage: getProjectStorage(projectId) }
}

// 云端边缘代理 baseApi 以 /_ 结尾，WebSocket 分支会自行拼接 _ws。
const getCloudWsBaseApi = () => getBaseApi().replace(/\/_$/, '')
const isRecord = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

// Axios 与 NDJSON 都要遵守项目运行态、云端边缘代理和二次校验的同一请求契约。
function packageRequestOptions<T extends PackageRequestConfig>(config: T): T {
  if (isAiClientToolSilentRequest()) {
    config.hiddenError = true
  }

  if (config.expectedToken !== undefined) {
    const activeToken = getToken() || ''
    const allowSameAccountReplay = (
      config.allowSameAccountReloginReplay !== false
      && isSameAccountReloginSuccessor(config.expectedToken, activeToken)
    )
    if (activeToken !== config.expectedToken && !allowSameAccountReplay) {
      throw new CanceledError('session_changed')
    }
  }

  const headers = config.headers || {}
  config.headers = headers
  const cache = getVerifyHeadersCache()
  const locationProjectContext = getProjectContext()
  const projectContext = config.projectContext === false ? undefined : locationProjectContext
  // 私有化部署无 projectStorage，locationProjectContext 恒为 undefined，不影响私有化常规请求。
  config.__externalProjectContext = Boolean(config.projectContext === false && locationProjectContext)

  if (projectContext) {
    const { storage: projectStorage } = projectContext
    if (projectStorage?.token) headers[TOKEN_KEY] = projectStorage.token
  } else {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) headers[TOKEN_KEY] = token
    else if (TOKEN_KEY in headers) delete headers[TOKEN_KEY]
  }

  // 跳过本地凭证不改变项目路由；应用路径不能成为租户域名。
  const domain = getRequestTenantDomain(config.tenantDomain)
  if (domain) headers['X-Tenant-Domain'] = domain
  else delete headers['X-Tenant-Domain']

  applyApplicationScopeHeaders(
    headers,
    config.applicationScope,
    getBusinessApplicationScopeId(getApplicationRuntimeEntry()),
    config.projectContext,
    config.orgScope,
  )

  if (cache?.key && cache?.token) {
    headers['x-verify-key'] = cache.key
    headers['x-verify-token'] = cache.token
  }

  if (isFromCloud() && config.url) {
    config.baseURL = getFromCloudPathName()
    config.url = config.url.replace(/^\/+/, '')
  }

  // 项目登录页显式跳过项目会话的请求，也不能携带主账号的 token 或二次校验凭证。
  if (config.projectContext === false && isProjectLoginEntry()) {
    const authHeaders = [TOKEN_KEY.toLowerCase(), 'x-verify-key', 'x-verify-token']
    for (const key of Object.keys(headers)) {
      if (authHeaders.includes(key.toLowerCase())) delete headers[key]
    }
  }

  stripEdgeRequestHeaders(headers, config)
  applyTimeZoneHeader(headers, config)
  return config
}

function applyRequestOptions<T extends PackageRequestConfig>(
  config: T,
  requestOptions: PackageRequestOptions,
): T {
  const extraOptions = requestOptions(config)
  if (!isRecord(extraOptions) || extraOptions === config) return config

  const { headers, ...restOptions } = extraOptions
  Object.assign(config, restOptions)
  if (isRecord(headers)) {
    config.headers = { ...(config.headers || {}), ...headers }
  }
  return config
}

/** 初始化 package */
export const initPackages = ({ accountOnly = false } = {}) => {
  if (isSubApp) return

  let token = getToken()
  let tokenKey = TOKEN_KEY_URL
  if (!token) return

  if (!accountOnly && PersonalToken.value) {
    token = PersonalToken.value
    tokenKey = PersonalUrlKey
  }

  const protocol = window.location.protocol.replace('http', 'ws')
  const host = document.location.host
  const filterHost = host.endsWith('/') ? host.substring(0, host.length - 1) : host
  let url = `${protocol}${filterHost}${getBaseApi()}/messaging/${token}?${tokenKey}=${token}`

  const projectContext = getProjectContext()
  if (projectContext) {
    const { storage: projectStorage } = projectContext
    if (projectStorage?.token) {
      const api = String(projectStorage.apiUrl || `${protocol}${filterHost}${getBaseApi()}`)
        .replace(/^http:/, 'ws:')
        .replace(/^https:/, 'wss:')
        .replace(/\/undefined(?=\/|$)/g, '')
        .replace(/\/$/, '')
      const params = new URLSearchParams({ [tokenKey]: projectStorage.token })
      const domain = getRequestTenantDomain()
      if (domain) params.set('X-Tenant-Domain', domain)
      url = `${api}/messaging/${encodeURIComponent(projectStorage.token)}?${params}`
    }
  }
  wsClient.setOptions({
    onError: message => {
      if (!dispatchSocketSubscriptionError(message)) {
        notification.error({ key: 'websocket-error', message: message.message })
      }
    },
  })
  if (isFromCloud()) {
    url = `${getCloudWsBaseApi()}/_ws/messaging?${TOKEN_KEY_URL}=${token}`
  }
  wsClient.initWebSocket(url)
  wsClient.connect()
}

export const initAxios = (config: any = {}, host: { handleReconnect?: () => Promise<unknown> } = {}) => {
  // 仅在私有化部署开启续登且入口提供回调时启用；其余情况会话失效后跳转登录页。
  const isCreateTokenRefresh =
    import.meta.env.VITE_TOKEN_REFRESH === 'true' && isPrivateDeployment() && !!host.handleReconnect
  const identityLoginUrls = ['/user/identity/login/_request', '/user/identity/login/_confirm']
  const authSubmitUrls = ['/authorize/login', ...identityLoginUrls]
  const authBootstrapUrls = ['/authorize/login/configs', '/authorize/captcha/', '/user/identity/providers']
  const filterUrl = [
    '/system/version',
    '/system/config/front',
    '/authorize/captcha/config',
    '/authorize/captcha/image',
    '/authorize/captcha/context',
    '/authorize/captcha/altcha/challenge',
    '/authorize/captcha/altcha/prevalidate',
    '/application/sso/bind-code',
    '/authorize/login',
    '/application/',
    '/application/sso/_all',
    '/personal/token/',
    '/verify/captcha/_confirm',
    '/verify/identity/',
    '/user/identity/_me',
    '/user/identity/providers',
    ...identityLoginUrls,
  ]

  let settings = {
    langKey,
    isCreateTokenRefresh,
    tokenExpiration: (err?: AxiosError) => {
      const requestConfig = err?.config as PackageRequestConfig & { signal?: AbortSignal } | undefined
      // 已被调用方主动取消的过期请求（如私有化同文档切换应用后取消的旧项目菜单请求）不得触发退出或续登。
      if (requestConfig?.signal?.aborted) {
        throw new CanceledError('request_aborted')
      }
      const url = requestConfig?.url
      const normalizedUrl = url ? (url.startsWith('/') ? url : `/${url}`) : ''
      const requestPath = normalizedUrl.split('?')[0]
      if (requestPath && authSubmitUrls.some(pattern => requestPath === pattern || requestPath.endsWith(pattern))) {
        if (isCreateTokenRefresh && err) {
          // 私有化续登模式下，登录/续登接口自身返回 401 不能进入刷新队列，同时补齐被 throw 绕过的全局错误提示。
          const resp = err.response
          const description = (resp?.data as any)?.result?.text || i18n.global.t('Login.loginFailed')
          settings.handleError(description, resp?.status ?? 401, err)
          throw err
        }
        return
      }
      if (requestConfig?.skipTokenExpiration) {
        if (isCreateTokenRefresh && err) throw err
        return
      }
      const token = getToken()
      const requestToken = getHeaderToken(requestConfig?.headers)
      if (err) {
        // 私有化、云运营端与 SaaS 项目/应用统一隔离旧凭证与登录前匿名请求的迟到 401，防止误杀新会话、误弹续登或误报“用户未登录”。
        if (requestToken && requestToken !== token) {
          throw new CanceledError('session_changed')
        }
        if (!requestToken && token) {
          throw new CanceledError('session_changed')
        }
        if (requestPath && authBootstrapUrls.some(pattern => requestPath.includes(pattern))) {
          if (isCreateTokenRefresh) throw err
          return
        }
        if (!requestToken && !token && url && filterUrl.some(pattern => url.includes(pattern))) {
          if (isCreateTokenRefresh) throw err
          return
        }
      }
      if (requestConfig?.__externalProjectContext) {
        if (isCreateTokenRefresh && err) throw err
        return
      }
      if (isCreateTokenRefresh && (requestPath === '/user-token/reset' || requestPath.endsWith('/user-token/reset'))) throw err
      if (!token || !isCreateTokenRefresh) {
        clearVerifyCache()
        jumpLogin({ expiredToken: requestToken ?? null })
      }
    },
    handleReconnect: host.handleReconnect ?? (() => Promise.resolve()),
    filter_url: filterUrl,
    handleError: (description: string, key: string | number, err: any) => {
      const resp = err?.response
      const requestConfig = err?.config || resp?.config
      // 已被调用方主动取消的过期请求不得再弹错误提示或触发二次校验重试。
      if (requestConfig?.signal?.aborted) return
      const data = resp?.data
      const isVerifyRequired =
        resp?.status === 403 &&
        (data?.code === 'verify.required' || data?.message === 'error.verify.requred')
      if (isVerifyRequired) return handleVerifyAndRetry(err)
      if (isVerifyCanceledError(description, err)) return

      const _description = resolveApiErrorDescription(
        description,
        key,
        err,
        (k: string) => String(i18n.global.t(k)),
        typeof i18n.global?.te === 'function' ? (k: string) => i18n.global.te(k) : undefined,
      )

      if (!isSilentErrorRequest(requestConfig, resp?.status)) {
        notification.error({
          style: { zIndex: 1040 },
          key: key as string,
          message: '',
          description: _description,
        })
      }
    },
    requestOptions: packageRequestOptions,
  }

  if (isSubApp) {
    const parentData = (window as any).microApp.getGlobalData()
    if (parentData.axiosSettings) settings = { ...settings, ...parentData.axiosSettings }
  }
  if (Object.keys(config?.axiosSettings || {}).length) {
    settings = { ...settings, ...config.axiosSettings }
  }

  settings.isCreateTokenRefresh = isCreateTokenRefresh
  const requestOptions = settings.requestOptions as PackageRequestOptions
  crateAxios(settings)
  if (!BASE_API) getInstance().defaults.baseURL = '/'

  ndJson.create({
    langKey: settings.langKey,
    filter_url: settings.filter_url,
    tokenExpiration: settings.tokenExpiration,
    handleRequest(cfg) {
      return applyRequestOptions(cfg as typeof cfg & PackageRequestConfig, requestOptions)
    },
  })
}

/** 登出/跳转登录前清理校验缓存，避免下一用户复用上一用户的 verify key/token */
export function clearVerifyCache() {
  clearVerifyCacheState()
}

export const loadMicroApp = () => {
  (window as any).microApp?.addDataListener((data: any) => {
    if (data.token) setToken(data.token)
    if (data.appId) LocalStore.set('appId', data.appId)
  }, true)

  if (!isSubApp) {
    microApp.setGlobalData({
      api: {
        moduleRegistry,
        onTabSaveSuccess: (id: string, url: string, options?: Record<string, any>) => {
          const tabInstance = window.open(url) as WindowProxy
          ;(tabInstance as any).onTabSaveSuccess = (_sourceId: string, value: any) => {
            if (_sourceId === id) options?.onSuccess?.(value)
          }
        },
        onTabSaveSuccessBack: (id: string, data?: any) => {
          ;(window as any).onTabSaveSuccess(id, data)
          setTimeout(() => window.close(), 300)
        },
        routerFallback,
      },
    })
  }
}
