import type { Composer } from 'vue-i18n'
import type { NotificationField, NotificationProviderMetadata } from './types'

// 旧接口只有服务商 ID，按当时的两种报文补齐编辑字段。显式空列表不回退。
export function legacyNotificationProviders(type: string, ids?: string[]): NotificationProviderMetadata[] {
  const field = (id: string, type: NotificationField['type'] = 'string') => ({ id, type, name: id })
  const sms = type === 'sms'
  return (ids ?? [sms ? 'aliyunSms' : 'embedded']).map(id => ({
    type, id, name: id,
    configuration: sms
      ? [field('regionId'), field('accessKeyId'), field('secret', 'password')]
      : [field('host'), field('port', 'int'), field('username'), field('password', 'password'), field('sender')],
    template: sms ? [field('signName'), field('code')] : [field('subject')],
  }))
}

// 未装配通知前端时，仅为旧协议的两种表单保留原有译文，扩展服务商沿用元数据名称。
export function legacyNotificationLabels(provider: NotificationProviderMetadata, t: Composer['t']) {
  const { type, id } = provider
  if (!(type === 'sms' && id === 'aliyunSms' || type === 'email' && id === 'embedded')) return provider
  const prefix = 'components.NotificationConfig.legacy.'
  const label = (field: NotificationField) => ({ ...field, name: t(prefix + field.id, field.name || field.id) })
  return { ...provider, name: type === 'sms' ? t(prefix + 'aliyunSms') : provider.name,
    configuration: provider.configuration.map(label), template: provider.template.map(label) }
}
