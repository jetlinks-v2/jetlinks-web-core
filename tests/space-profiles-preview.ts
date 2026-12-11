import { createApp, defineAsyncComponent, h } from 'vue'
import Antd, { ConfigProvider } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { createI18n } from 'vue-i18n'
import ObjectBusinessProfiles from '../src/components/ObjectPage/ObjectBusinessProfiles.vue'
import type { ObjectBusinessProfileSource } from '../src/object-capability/business-profiles'
import { moduleRegistry } from '../src/utils/module-registry-state'
import 'ant-design-vue/dist/reset.css'
import '../src/style.css'

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/test/space-domain' + path, { method,
    headers: { Authorization: 'Bearer test-admin', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) })
  const payload = await response.json()
  if (response.status !== 200) throw Object.assign(new Error(payload.message || String(response.status)), { status: response.status })
  return payload.result
}
const source: ObjectBusinessProfileSource = {
  list: object => request(`/spaces/${encodeURIComponent(object.id)}/profiles`),
  async patch(object, profile, patch) {
    if (!profile.typeBinding) throw new Error('This profile uses its original business actions')
    const saved = await request<{ revision: number; values: Record<string, unknown> }>(`/spaces/${encodeURIComponent(object.id)}/profiles/${encodeURIComponent(profile.typeBinding.businessTypeId)}`, 'PATCH', {
      expectedRevision: profile.typeBinding.revision, changes: patch.customFields,
    })
    return { revision: saved.revision, values: { customFields: saved.values } }
  },
}
const object = { type: 'space', id: new URLSearchParams(location.search).get('space') || 'community' }
moduleRegistry.register('fire-archive-fixture', { objectPages: { 'test-fire.archive': {
  name: () => '消防资料', objectTypes: ['space'],
  businessProfile: { providerId: 'test-fire-profiles', profileKeys: ['fire-archive'] },
  component: defineAsyncComponent(() => import('./FireArchivePageFixture.vue')),
} } })
if (new URLSearchParams(location.search).get('page') === 'module') {
  moduleRegistry.register('space-profile-fixture', { objectPages: { 'test-property.profile': {
    name: () => '物业资料', objectTypes: ['space'], businessProfile: { providerId: 'object-type-bindings', profileKeys: ['test-property-profile'] },
    component: defineAsyncComponent(() => import('./SpaceProfilePageFixture.vue')),
  } } })
}
createApp({ render: () => h(ConfigProvider, { locale: zhCN }, () => h('main', {
  style: 'max-width:1000px;margin:24px auto;padding:0 16px 32px',
}, [h('h1', '小区多业务资料'), h(ObjectBusinessProfiles, { object, source })])) })
  .use(Antd).use(createI18n({ legacy: false, locale: 'zh', messages: { zh: {} } })).mount('#app')
