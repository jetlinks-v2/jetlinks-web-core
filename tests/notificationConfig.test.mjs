import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createI18n } from 'vue-i18n'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

const load = createModuleLoader({
  '@jetlinks-web-core/utils/components-registry': {
    componentsRegistry: { getRegistry: key => key === 'notification-config:sms'
      ? [{ code: 'registered', extraOptions: { labelKey: 'plugin.name' } }] : [] },
  },
})
const { notificationProviderName } = load('components/NotificationConfig/provider.ts')
const { legacyNotificationProviders, legacyNotificationLabels } = load('components/NotificationConfig/legacy.ts')

test('provider labels respect the registration, the API names and the two legacy forms', () => {
  for (const locale of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(readFileSync(new URL(`../src/locales/lang/${locale}.json`, import.meta.url), 'utf8'))
    messages['plugin.name'] = 'SMS provider'
    const { t } = createI18n({ legacy: false, locale, messages: { [locale]: messages } }).global
    const sms = legacyNotificationProviders('sms')[0]
    const email = legacyNotificationProviders('email')[0]
    assert.notEqual(notificationProviderName(sms, t), sms.id)
    for (const form of [sms, email]) {
      const labels = legacyNotificationLabels(form, t)
      for (const field of [...labels.configuration, ...labels.template]) {
        assert.notEqual(field.name, field.id)
        assert.ok(!field.name.startsWith('components.'))
      }
    }
    assert.equal(notificationProviderName({ ...sms, id: 'registered' }, t), 'SMS provider')
    const other = { type: 'sms', id: 'mobile', name: 'Other SMS',
      configuration: [{ id: 'secret', name: 'API Key' }], template: [{ id: 'code', name: 'Campaign' }] }
    assert.equal(notificationProviderName(other, t), other.name)
    assert.deepEqual(legacyNotificationLabels(other, t), other)
    assert.equal(notificationProviderName({ ...email, id: 'registered', name: 'Other SMTP' }, t), 'Other SMTP')
  }
})
