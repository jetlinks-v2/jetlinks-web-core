import { Request, ndJson, request, type NdJsonRequestConfig } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import { getToken } from '@jetlinks-web/utils'
import { beginLogoutRequest } from '@jetlinks-web-core/router/login-transition'
import { bindingRequest, type BindingContext } from './system/bind'

// 登录前尚未确认项目身份，URL 中的应用 ID 不能作为租户域名发送。
const loginRequestConfig = { projectContext: false, tenantDomain: false, orgScope: false } as const

/**
 * 登录
 * @param data
 * @returns
 */
export const login = (data: any) => request.post('/authorize/login', data, loginRequestConfig)

/**
 * 无当前会话时直接完成本地退出；注销请求期间暂缓并发 401 回跳。
 */
export const logout = async () => {
  const currentToken = getToken()
  if (!currentToken) return { success: true }

  const complete = beginLogoutRequest()
  try {
    const response = await request.get('/user-token/reset', undefined, {
      orgScope: false,
      expectedToken: currentToken,
      allowSameAccountReloginReplay: false,
    })
    const latestToken = getToken()
    // 注销请求期间若其他标签页已写入新凭证，不得再用旧注销结果清理新会话。
    const sessionChanged = Boolean(latestToken && latestToken !== currentToken)
    complete(!sessionChanged && response.success === true)
    return sessionChanged ? { success: false } : response
  } catch (error) {
    const latestToken = getToken()
    const sessionChanged = Boolean(latestToken && latestToken !== currentToken)
    // 注销请求期间若其他标签页已写入新凭证，忽略旧注销的 401/取消异常，不抛错也不清理新会话。
    if (sessionChanged) {
      complete(false)
      return { success: false }
    }
    // 注销时服务端会话已经结束，不能让并发 401 恢复退出前页面。
    if ((error as { response?: { status?: number } } | null)?.response?.status === 401) {
      complete(true)
      return { success: true }
    }
    complete(false)
    throw error
  }
}

/**
 * 获取验证码
 */
const imageUrl = '/authorize/captcha/image?width=130&height=30'
type CaptchaImage = { base64: string; key: string }
export const codeUrl = (context?: BindingContext) => context
  ? bindingRequest<CaptchaImage>(context, imageUrl)
  : codeUrlWithoutProjectContext()

/**
 * 登录加密信息
 * @returns
 */
export const encryptionConfig = (context?: BindingContext) => context
  ? bindingRequest<{ encrypt?: { enabled: boolean; publicKey: string; id: string } }>(context, '/authorize/login/configs')
  : request.get('/authorize/login/configs', {}, loginRequestConfig)

/**
 * 验证码配置
 * @returns
 */
export const captchaConfig = (context?: BindingContext) => context
  ? bindingRequest<{ enabled: boolean }>(context, '/authorize/captcha/config')
  : request.get('/authorize/captcha/config', {}, loginRequestConfig)


/**
 * 登录
 * @returns
 */
export const authLogin = (data: any, context?: BindingContext) => context
  ? bindingRequest<{ token: string }>(context, '/authorize/login', data)
  : request.post('/authorize/login', data, loginRequestConfig)

/**
 * 获取当前登录用户信息
 */
export const userDetail = (context?: BindingContext) => context
  ? bindingRequest<{ username: string; name?: string; avatar?: string }>(context, '/user/detail')
  : request.get('/user/detail', undefined, { orgScope: false })

/**
 * 查询初始化配置信息
 * @returns
 */
export const getInitSet = () => request.get(`/user/settings/init`, undefined, { orgScope: false })

/**
 * 查看后端配置模块
 */
export const queryModal  = (serviceId:string) => request.get(`/command-supports/service/${serviceId}/exists`, undefined, { orgScope: false })

/**
 * 获取支持的SSO的应用
 * @returns
 */
export const bindInfo = () => request.get(`/application/sso/_all`, {}, loginRequestConfig)

export const getOAuth2 = (params: any) => request.get('/oauth2/authorize', params, { orgScope: false })

export const initApplication = (clientId: string | number): Promise<AxiosResponseRewrite<{ name: string }>> =>
  request.get(`/application/${clientId}/info`, undefined, { orgScope: false })

// ---------------------------------------------------------------------------
// 运行时登录页（src/views/login/）专用端点
//
// 登录请求同时跳过本地项目 token / Scope 和租户头；
// 登录成功后由既有流程建立项目或应用上下文。
// ---------------------------------------------------------------------------

const userIdentityRequest = new Request('/user/identity')
const applicationRequest = new Request('/application')

/**
 * 登录（不复用本地项目会话和租户头）
 */
export const loginWithoutProjectContext = (data: any) =>
  request.post('/authorize/login', data, loginRequestConfig)

/**
 * 获取图片验证码（不复用本地项目会话和租户头）
 */
export const codeUrlWithoutProjectContext = (): Promise<AxiosResponseRewrite<CaptchaImage>> =>
  request.get(imageUrl, {}, loginRequestConfig)

/**
 * 获取支持的 SSO 应用（不复用本地项目会话和租户头）
 */
export const bindInfoWithoutProjectContext = () =>
  request.get(`/application/sso/_all`, {}, loginRequestConfig)

export interface IdentityProvider {
  id: string
  name: string
  type: string
  properties?: Record<string, any>
}

export interface IdentityResponseResult {
  requestId: string
  token: string
  context: Record<string, any>
}

export interface IdentityRequestParams {
  provider: string
  identity: string
}

export interface IdentityConfirmParams extends IdentityResponseResult {
  params: {
    code?: string
    password?: string
    [key: string]: any
  }
}

/**
 * 获取登录方式
 */
export const getIdentityProviders = (options?: { signal?: AbortSignal }) =>
  userIdentityRequest.get<IdentityProvider[]>(`/providers?loginOnly=true`, {}, { ...loginRequestConfig, ...options })

/**
 * 验证邮箱或者手机号等
 */
export const identityRequest = (data: IdentityRequestParams) =>
  userIdentityRequest.post<any>(`/login/_request`, data, loginRequestConfig)

/**
 * 验证码 / 密码确认登录
 */
export const identityConfirm = (data: IdentityConfirmParams) =>
  userIdentityRequest.post<any>(`/login/_confirm`, data, loginRequestConfig)

interface AsyncLoginEvent {
  type?: string
  message?: string
  result?: Record<string, unknown> | string
}

/**
 * SSO 扫码异步登录（NDJSON 流）
 * @param appId SSO 应用 ID
 * @param forBind 是否用于绑定流程
 */
export const scanLoginAsync = (appId: string, forBind = false) => {
  const query = forBind ? '?forBind=true' : ''
  // 登录后的账号绑定仍使用当前项目和应用上下文。
  const options: Partial<NdJsonRequestConfig> = forBind ? { orgScope: false } : loginRequestConfig
  return ndJson.get<AsyncLoginEvent>(`/application/sso/${appId}/login/_async${query}`, undefined, options)
}

export interface ApplicationSsoLoginResult {
  bound: boolean
  bindCode?: string
  token?: string
  userId?: string
}

/**
 * 微信授权回调后，使用 code 换取登录 token
 * @param appId 应用 ID
 * @param code 微信授权 code
 */
export const notifyApplicationLoginResult = (appId: string, code: string) =>
  applicationRequest.post<ApplicationSsoLoginResult>(`/${appId}/notify-result`, { code }, loginRequestConfig)
