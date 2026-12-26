import type { Composer } from 'vue-i18n'
import { componentsRegistry } from '@jetlinks-web-core/utils/components-registry'
import { legacyNotificationLabels } from './legacy'
import type { NotificationProviderMetadata } from './types'

export function notificationRegistration({ type, id }: NotificationProviderMetadata) {
  return componentsRegistry.getRegistry('notification-config:' + type).find(item => item.code === id)
}

export function notificationProviderName(provider: NotificationProviderMetadata, t: Composer['t']) {
  const registration = notificationRegistration(provider)
  const key = registration?.extraOptions?.labelKey
  if (key) return t(key, provider.name || provider.id)
  return (registration ? provider : legacyNotificationLabels(provider, t)).name || provider.id
}
