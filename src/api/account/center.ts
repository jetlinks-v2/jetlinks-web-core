import { ndJson, request } from '@jetlinks-web/core'
import { getToken } from '@jetlinks-web/utils'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { mergeRegisteredNoticeProviders } from '@jetlinks-web-core/layout/components/noticeListHandler'
import type { NotificationSubscriptionRequestOptions } from './notificationSubscription'
import type { Observable } from 'rxjs'

export { getThemeStyle_api, saveThemeStyle_api } from './theme'

export const getSsoBinds_api = (): any =>request.get(`/application/sso/me/bindings`)

export type SsoBindingEvent =
  | { type: 'init'; result: string }
  | { type: 'processing' }
  | { type: 'success'; result: { bound: boolean } }
  | { type: 'failed'; message?: string }

/** 与项目已有扫码绑定保持一致：绑定当前账号，不自动创建登录账号。 */
export const getSsoBindingEvents_api = (appId: string): Observable<SsoBindingEvent> =>
  ndJson.get('/application/sso/' + encodeURIComponent(appId) + '/login/_async?forBind=true&autoCreateUser=false')

type PasswordContext = { permissions: { id: string; actions: string[] }[] }

function hasAction(permissions: PasswordContext['permissions'], resource: string, action: string) {
  return permissions.some(({ id, actions }) =>
    Array.isArray(actions) && (id === resource || id === '*') && (actions.includes(action) || actions.includes('*')))
}

async function querySelfProfile(isPlatformAdmin: boolean) {
  try {
    const response: AxiosResponseRewrite<PasswordContext> = await request.get(
      '/authorize/context', {}, { projectContext: false, hiddenError: true },
    )
    const permissions = response.result?.permissions
    if (response.success && Array.isArray(permissions)) {
      const selfProfile = permissions.some(({ id, actions }) => id === 'self-profile' && Array.isArray(actions) && actions.length > 0)
      if (!selfProfile) return false
      return !isPlatformAdmin || !hasAction(permissions, 'user', 'update-self-pwd')
    }
  } catch {
    return undefined
  }
}

const passwordRoutes = new WeakMap<object, {
  userId: string
  token: string
  isSuperAdmin: boolean
  isPlatformAdmin: boolean
  permissions: ReturnType<typeof useAuthStore>['permissions']
  probe: ReturnType<typeof querySelfProfile>
}>()

async function withPasswordRoute<Result>(
  send: (consoleProfile: boolean) => Promise<AxiosResponseRewrite<Result>>,
  expectedToken?: string,
) {
  let user, auth, token
  try {
    user = useUserStore()
    auth = useAuthStore()
    token = getToken()
  } catch {
    return send(false)
  }
  if (expectedToken !== undefined && (token || '') !== expectedToken) {
    throw new Error('session_changed')
  }
  const { userInfo } = user
  const userId = userInfo?.id
  const isSuperAdmin = user.isSuperAdmin === true
  const isPlatformAdmin = user.isPlatformAdmin === true
  if (isSuperAdmin || !userId || !token) return send(false)
  const { permissions } = auth
  let route = passwordRoutes.get(userInfo)
  if (
    !route || route.userId !== userId || route.token !== token
    || route.isSuperAdmin !== isSuperAdmin || route.isPlatformAdmin !== isPlatformAdmin
    || route.permissions !== permissions
  ) {
    route = { userId, token, isSuperAdmin, isPlatformAdmin, permissions, probe: querySelfProfile(isPlatformAdmin) }
    passwordRoutes.set(userInfo, route)
  }
  const consoleProfile = await route.probe
  if (
    user.userInfo !== userInfo || user.userInfo.id !== userId || getToken() !== token
    || (expectedToken !== undefined && (getToken() || '') !== expectedToken)
    || user.isSuperAdmin === true || auth.permissions !== permissions
  ) {
    throw new Error('')
  }
  if (consoleProfile === undefined && passwordRoutes.get(userInfo) === route) passwordRoutes.delete(userInfo)
  return send(consoleProfile === true)
}

// 修改登录用户信息
export const updateMeInfo_api = (
  data: object,
  options?: { expectedToken?: string },
): Promise<AxiosResponseRewrite<unknown>> => {
  const expectedToken = options?.expectedToken !== undefined
    ? options.expectedToken
    : (typeof getToken === 'function' ? (getToken() || '') : undefined)
  return request.put('/user/detail', data, {
    orgScope: false,
    ...(expectedToken !== undefined ? { expectedToken } : {}),
  })
}
// 修改登录用户密码
export const updateMepsd_api = (data: object, options?: { expectedToken?: string }) => {
  const expectedToken = options?.expectedToken !== undefined
    ? options.expectedToken
    : (typeof getToken === 'function' ? (getToken() || '') : undefined)
  return withPasswordRoute<boolean>(consoleProfile => request.put(
    consoleProfile ? '/console/profile/password' : '/user/passwd',
    data,
    {
      orgScope: false,
      ...(expectedToken !== undefined ? { expectedToken, allowSameAccountReloginReplay: false } : {}),
    },
  ), expectedToken)
}
// 重置登录用户密码（忘记密码）
export const resetPassword_api = (data: { password: string }, options?: { expectedToken?: string }) => {
  const expectedToken = options?.expectedToken !== undefined
    ? options.expectedToken
    : (typeof getToken === 'function' ? (getToken() || '') : undefined)
  return withPasswordRoute<void>(consoleProfile => request.post(
    consoleProfile ? '/console/profile/password/_reset' : '/user/passwd/_reset',
    data,
    {
      orgScope: false,
      ...(expectedToken !== undefined ? { expectedToken, allowSameAccountReloginReplay: false } : {}),
    },
  ), expectedToken)
}
const resolveSelfMutationExpectedToken = (options?: { expectedToken?: string }) => {
  if (options?.expectedToken !== undefined) return options.expectedToken
  const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
  return hasRuntimeStorage && typeof getToken === 'function' ? (getToken() || '') : undefined
}

// 第三方账号解绑
export const unBind_api = (appId: string, options?: { expectedToken?: string }) => {
  const expectedToken = resolveSelfMutationExpectedToken(options)
  return request.post(`/application/sso/${appId}/unbind/me`, [], expectedToken !== undefined ? { expectedToken } : undefined)
}
/**
 * 校验字段合法性
 * @param type 类型
 * @param name 值
 */
export const validateField_api =  (type: 'username' | 'password', name: string) => request.post(`/user/${type}/_validate`,name,{
    headers: {
        'Content-Type': 'text/plain'
    }
});
/**
 * 校验旧密码是否正确
 * @param password 旧密码
 */
export const checkOldPassword_api = (password: string) =>
  withPasswordRoute<{ passed: boolean; reason?: string }>(consoleProfile => request.post(
    consoleProfile ? '/console/profile/password/_validate' : '/user/me/password/_validate',
    password,
    { headers: { 'Content-Type': 'text/plain' }, orgScope: false },
  ))

// 我的订阅
// 查询当前用户可访问的通道配置
export const getAllNotice = (options?: NotificationSubscriptionRequestOptions) =>
    request.get(`/notify/channel/all`, undefined, options);

/** 接收分类可由业务数据源提供，不要求用户拥有发送通道配置。 */
export const getReceivedNoticeProviders = async () => {
    const registered = mergeRegisteredNoticeProviders([]);
    try {
        const response = await getAllNotice();
        return { ...response, result: mergeRegisteredNoticeProviders(response.result || []) };
    } catch (error) {
        if (!registered.length) throw error;
        return { status: 200, success: true, result: registered };
    }
};


// 当前登录用户权限信息
export { getMe_api } from '../auth'
// 设置登录用户选择的页面
export const setView_api = (data: object, options?: { expectedToken?: string }) => {
  const expectedToken = resolveSelfMutationExpectedToken(options)
  return request.patch(`/user/settings/view/user`, data, {
    orgScope: false,
    ...(expectedToken !== undefined ? { expectedToken } : {}),
  })
}
// 当前登录用户选择的页面
export const getView_api = () => request.get(`/user/settings/view/user`, undefined, { orgScope: false });

/**
 * 查询创建的个人令牌
 * @param data 通用查询参数
 */
export const getCreatedPersonalTokens_api = (data:object) => request.post(`/personal/token/created/_query/no-paging`, data);

/**
 * 新增/编辑个人令牌
 * @param data 个人令牌信息
 * @param params 编辑时 false 保留原访问令牌并更新权限，true 吊销旧令牌；省略时沿用后端默认值
 */
export const savePersonalToken_api = (
  data: object,
  params?: { revokeAccessTokens: boolean },
  options?: { expectedToken?: string },
): Promise<{ success: boolean; result: { accessToken?: string | null } }> => {
  const expectedToken = resolveSelfMutationExpectedToken(options)
  const requestConfig = params || expectedToken !== undefined
    ? {
      ...(params ? { params } : {}),
      ...(expectedToken !== undefined ? { expectedToken } : {}),
    }
    : undefined
  return request.post(`/personal/token/me/_save`, data, requestConfig)
}

/**
 * 删除个人令牌
 * @param tokenId 个人令牌ID
 */
export const deletePersonalToken_api = (tokenId: string, options?: { expectedToken?: string }) => {
  const expectedToken = resolveSelfMutationExpectedToken(options)
  return request.remove(`/personal/token/me/${tokenId}`, undefined, expectedToken !== undefined ? { expectedToken } : undefined)
}

/** 用户身份：获取支持的身份提供商（如 email、mobile） */
export const getIdentityProviders_api = (): Promise<AxiosResponseRewrite<{ id: string; name: string }[]>> => request.get(`/user/identity/providers`);

/** 用户身份：获取当前用户已绑定的身份列表（邮箱、手机号等） */
export const getSelfIdentities_api = (
  options?: { expectedToken?: string },
): Promise<AxiosResponseRewrite<{ id: string; userId: string; provider: string; identity: string; boundTime?: number; isPrimary?: boolean }[]>> =>
  request.get(`/user/identity/_me`, undefined, options?.expectedToken !== undefined ? { expectedToken: options.expectedToken } : undefined);

/** 用户身份：请求验证（如发送验证邮件/短信以绑定新邮箱或手机号） */
export const requestIdentityValidation_api = (
  data: { provider: string; identity: string; params?: Record<string, unknown> },
  options?: { expectedToken?: string },
): Promise<AxiosResponseRewrite<{ requestId: string; token: string; context?: Record<string, unknown>; intervalSeconds?: number }>> => {
  const expectedToken = options?.expectedToken !== undefined
    ? options.expectedToken
    : (typeof getToken === 'function' ? (getToken() || '') : undefined)
  return request.post(`/user/identity/_validation`, data, expectedToken !== undefined
    ? { expectedToken }
    : undefined)
}

/** 用户身份：确认验证（如邮箱/手机验证码确认绑定） */
export const confirmIdentityValidation_api = (
  provider: string,
  data: { requestId: string; token: string; context?: Record<string, unknown>; params?: Record<string, string> },
  options?: { expectedToken?: string },
) => {
  const expectedToken = options?.expectedToken !== undefined
    ? options.expectedToken
    : (typeof getToken === 'function' ? (getToken() || '') : undefined)
  return request.post(`/user/identity/${provider}/_confirm`, data, expectedToken !== undefined
    ? { expectedToken }
    : undefined)
}

/** 用户身份：解绑已绑定身份（如解绑邮箱/手机号），对应 UserIdentityController#unbind，body 为绑定ID列表 */
export const unbindIdentity_api = (
  provider: string,
  ids: string[],
  options?: { expectedToken?: string },
) => {
  const expectedToken = options?.expectedToken !== undefined
    ? options.expectedToken
    : (typeof getToken === 'function' ? (getToken() || '') : undefined)
  return request.post(`/user/identity/${provider}/_unbind`, ids, expectedToken !== undefined
    ? { expectedToken }
    : undefined)
}


export interface SecurityLoginRecord {
  id: string
  createTime?: number
  actionId?: string
  ip?: string
  ipRegion?: string
  exception?: string
}

/** 操作日志接口在服务端强制绑定当前用户；只查询已记录的平台账号登录。 */
export const getSelfLoginRecords_api = (): Promise<AxiosResponseRewrite<{ data: SecurityLoginRecord[]; total?: number }>> =>
  request.post('/logger/operation/user/me/_query', {
    pageIndex: 0,
    pageSize: 10,
    sorts: [{ name: 'createTime', order: 'desc' }],
    terms: [
      { column: 'actionId', termType: 'eq', value: '/authorize/login' },
    ],
  })

/** 使用当前用户设置读取后端维护的密码更新时间，不借用用户资料修改时间。 */
export const getPasswordChangeSetting_api = (): Promise<AxiosResponseRewrite<{ content?: string | number }>> =>
  request.get('/user/settings/userLoginInfo/lastPasswordChangeTime', undefined, { orgScope: false })
