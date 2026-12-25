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
