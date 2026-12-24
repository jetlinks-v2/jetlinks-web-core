import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'

export type SubscriptionState = 'enabled' | 'disabled'

export const SYSTEM_BULLETIN_PROVIDER = 'SystemBulletin'

export interface NotificationSubscriptionRequestOptions {
  hiddenError?: boolean
  signal?: AbortSignal
}

export interface NotificationChannelDefinition {
  id: string
  name?: string
  i18nName?: string
  receiverPolicy?: string | { value?: string }
}

/** 与消息模板共用的通道接收策略，只读元数据，不读取管理端配置。 */
export const getNotificationChannelDefinitions_api = (): Promise<AxiosResponseRewrite<NotificationChannelDefinition[]>> =>
  request.get('/notify/channel/providers')

export interface NotificationNotifierConfig {
  id: string
  type: string | { value: string }
  provider: string | { value: string }
}

/** 仅查询渠道定位所需标识，不读取通知器凭据，也不替代个人订阅的可用渠道。 */
export const getNotificationNotifierConfigs_api = (): Promise<AxiosResponseRewrite<NotificationNotifierConfig[]>> =>
  request.post('/notifier/config/_query/no-paging', { includes: ['id', 'type', 'provider'] }, { hiddenError: true })

// 获取通知订阅列表
export const getNoticeList_api = (query: Record<string, unknown> = {}, options?: NotificationSubscriptionRequestOptions) =>
  request.post(`/notifications/subscriptions/_query`, query, options);
// 保存通知订阅
export const save_api = (data:any, options?: NotificationSubscriptionRequestOptions) =>
  request.patch(`/notifications/subscribe`, data, options);

// 修改当前用户订阅状态，保留订阅实体及已选通知渠道
export const changeSubscriptionState_api = (id: string, state: SubscriptionState, options?: NotificationSubscriptionRequestOptions) =>
  request.put(`/notifications/subscription/${encodeURIComponent(id)}/_${state}`, {}, options);

export interface NotificationTypeDefinition {
  id: string
  name: string
  type?: { id: string; name: string }
}

/** 系统已注册的订阅类型，不代表已配置可用渠道。 */
export const getTypeList_api = (): Promise<AxiosResponseRewrite<NotificationTypeDefinition[]>> => request.get('/notifications/providers');

//获取订阅类型 新
export const getTypeListNew = (type:string) => request.get(`/notifications/current/${type}/providers`)

// 判断获取当前用户绑定信
export const getIsBindThird = () => request.get(`/user/third-party/me`);

// 生成OAuth2授权URL
export const getWechatOAuth2 = (configId: string, templateId: string, url: string) => request.get(`/notifier/wechat/corp/${configId}/${templateId}/oauth2/binding-user-url?redirectUri=${url}`);

export const getDingTalkOAuth2 = (configId: string, url: string) => request.get(`/notifier/dingtalk/corp/${configId}/oauth2/binding-user-url?authCode=${url}`);

// 获取oauth2授权的用户绑定码

export const getUserBind = (type: 'wechat' | 'dingtalk', params: any): Promise<AxiosResponseRewrite<string>> => request.get(`/notifier/${type}/corp/oauth2/user-bind-code`, params);

// 根据绑定码绑定当前用户
export const bindThirdParty = (type: string, provider: string, bindCode: string): Promise<AxiosResponseRewrite<unknown>> => request.post(`/user/third-party/me/${type}/${provider}/${bindCode}/_bind`);



