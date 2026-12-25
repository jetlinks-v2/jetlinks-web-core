import { getToken, LocalStore, setToken } from '@jetlinks-web/utils'
import { BASE_API, TOKEN_KEY, TOKEN_KEY_URL } from '@jetlinks-web/constants'
import { crateAxios, getInstance, wsClient, ndJson } from '@jetlinks-web/core'
import { jumpLogin } from '@jetlinks-web-core/router'
import { isProjectLoginEntry } from '@jetlinks-web-core/router/login-session'
import { notification } from 'ant-design-vue'
import { CanceledError, type AxiosError } from 'axios'
import { isSubApp, langKey, PersonalToken, PersonalUrlKey } from '@jetlinks-web-core/utils/consts'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import i18n from '@jetlinks-web-core/locales'
import {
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
  /** false 跳过项目会话，entry 仅采用入口项目码并隔离会话和核验凭据。 */
  projectContext?: false | 'entry'
  /** 统一核验已为本次重试写入请求头，不再应用历史核验缓存。 */
  verifyRetry?: boolean
  /** 入口身份确认请求不使用尚未确认的路径作为租户域名。 */
  tenantDomain?: false
  applicationScope?: MenuApplicationScope
  orgScope?: false | string
  url?: string
  baseURL?: string
  hiddenError?: boolean
  silent?: boolean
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

  const headers = config.headers || {}
  config.headers = headers
  const cache = config.verifyRetry ? null : getVerifyHeadersCache()
  const contextMode = config.projectContext
  const entryOnly = contextMode === 'entry'
  const projectContext = entryOnly || contextMode === false ? undefined : getProjectContext()

  if (projectContext) {
    const { storage: projectStorage } = projectContext
    if (projectStorage?.token) headers[TOKEN_KEY] = projectStorage.token
  } else {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) headers[TOKEN_KEY] = token
    else if (TOKEN_KEY in headers) delete headers[TOKEN_KEY]
  }

  const domain = getRequestTenantDomain(config.tenantDomain, entryOnly)
  if (domain) headers['X-Tenant-Domain'] = domain
  else delete headers['X-Tenant-Domain']

  applyApplicationScopeHeaders(
    headers,
    config.applicationScope,
    getApplicationRuntimeEntry().applicationId,
    entryOnly ? false : contextMode,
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

  // 入口请求与路由写法无关。公共验证码等旧调用仍按原规则隔离项目登录页的会话。
  if (entryOnly || (contextMode === false && isProjectLoginEntry())) {
    const authHeaders = [TOKEN_KEY.toLowerCase()]
    if (!config.verifyRetry) authHeaders.push('x-verify-key', 'x-verify-token')
    for (const key of Object.keys(headers)) {
      if (authHeaders.includes(key.toLowerCase())) delete headers[key]
    }
  }

  stripEdgeRequestHeaders(headers, config)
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

  let settings = {
    langKey,
    isCreateTokenRefresh,
    tokenExpiration: (err?: AxiosError) => {
      const url = err?.config?.url
      if (url && identityLoginUrls.includes(url.startsWith('/') ? url : `/${url}`)) {
        if (isCreateTokenRefresh) throw err
        return
      }
      const token = getToken()
      const requestToken = err?.config?.headers.get(TOKEN_KEY)
      if (requestToken && requestToken !== token && (isCreateTokenRefresh || isCloudTenantRuntime())) {
        throw new CanceledError('session_changed')
      }
      if (isCreateTokenRefresh && err?.config?.url === '/user-token/reset') throw err
      if (!token || !isCreateTokenRefresh) {
        clearVerifyCache()
        jumpLogin({ expiredToken: typeof requestToken === 'string' ? requestToken : undefined })
      }
    },
    handleReconnect: host.handleReconnect ?? (() => Promise.resolve()),
    filter_url: [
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
      '/user/identity/providers',
      '/user/identity/_me',
      ...identityLoginUrls,
    ],
    handleError: (description: string, key: string | number, err: any) => {
      const resp = err?.response
      const data = resp?.data
      const isVerifyRequired =
        resp?.status === 403 &&
        (data?.code === 'verify.required' || data?.message === 'error.verify.requred')
      if (isVerifyRequired) return handleVerifyAndRetry(err)
      if (isVerifyCanceledError(description, err)) return

      const requestConfig = err?.config || resp?.config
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
