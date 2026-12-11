import { defineAsyncComponent } from 'vue'
import { createI18n } from 'vue-i18n'
import type { ObjectPageDefinition } from '../src/types/object-page'
import type { ObjectMemberRef, ObjectMemberSelection } from '../src/object-capability/types'
import { objectCapabilityId } from '../src/object-capability/metadata'
import type { DataCapabilityRequest, PersistedOperationBinding } from '../src/data-capability/types'

export const fixtureI18n = createI18n({ legacy: false, locale: 'zh', messages: {
  zh: { title: '小区业务信息', refresh: '刷新', property: '物业资料', fire: '消防资料', facility: '设施概览',
    openFire: '查看消防信息', detail: '对象详情', loadFailed: '暂时无法读取业务信息' },
  en: { title: 'Community information', refresh: 'Refresh', property: 'Property information', fire: 'Fire information', facility: 'Facility overview',
    openFire: 'Open fire information', detail: 'Object details', loadFailed: 'Unable to load business information' },
} })
export const fixtureText = fixtureI18n.global.t
const role = new URLSearchParams(location.search).get('role') || 'admin'
async function http(path: string, method: string, body?: unknown, signal?: AbortSignal) {
  const response = await fetch('/test/space-domain' + path, { method, signal,
    headers: { Authorization: 'Bearer test-' + role, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) })
  const payload = await response.json()
  if (!response.ok) throw Object.assign(new Error(payload.message || String(response.status)), { status: response.status })
  return payload
}
export async function fixtureRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  return (await http(path, method, body)).result
}
export const fixtureCapabilityRequest: DataCapabilityRequest = {
  get: (url, params, config) => http(url.replace(/^\/relation/, '') + (params ? '?' + new URLSearchParams(params) : ''), 'GET', undefined, config?.signal),
  post: (url, body, config) => http(url.replace(/^\/relation/, '') + (config?.params ? '?' + new URLSearchParams(config.params) : ''), 'POST', body, config?.signal),
}
export const fixtureMembers = {
  spaceName: { type: 'space', providerId: 'space', kind: 'property', id: 'name' },
  spaceAddress: { type: 'space', providerId: 'space', kind: 'property', id: 'address' },
  facilityCount: { type: 'space', providerId: 'test-facility-overview', kind: 'property', id: 'videoChannels' },
  facilityQuery: { type: 'space', providerId: 'test-facility-overview', kind: 'query', id: 'videoChannels' },
  updateFireContact: { type: 'space', providerId: 'test-fire-profiles', kind: 'action', id: 'UpdateFireArchiveContact' },
} as const satisfies Record<string, ObjectMemberRef>

function selection(member: ObjectMemberRef): ObjectMemberSelection {
  const object = { objectType: member.type, objectSource: { source: 'upper' as const, upperKey: 'object' } }
  const ref = { capabilityId: objectCapabilityId(member), version: 1, config: { object } }
  return { object, member, binding: member.kind === 'action' ? { version: 1, operation: ref } : { version: 1, source: ref } }
}
export const fixturePages = {
  fire: 'test-fire.archive', fireDetail: 'test-fire.detail', property: 'test-property.profile', facility: 'test-facility.overview',
} as const
const FirePage = defineAsyncComponent(() => import('./FireArchivePageFixture.vue'))
export const fireFixturePages: Record<string, ObjectPageDefinition> = {
  [fixturePages.fire]: {
    name: () => fixtureText('fire'), objectTypes: ['space'],
    businessProfile: { providerId: 'test-fire-profiles', profileKeys: ['fire-archive'] }, component: FirePage,
    headerItems: [
      { id: 'open', kind: 'navigation', label: () => fixtureText('openFire'), target: context => {
        const profile = context.profile?.profile
        return profile?.record ? { ...profile.record, name: profile.name } : undefined
      } },
      { id: 'contact', kind: 'operation', selection: context => {
        if (!context.profile?.profile.record) return
        const selected = selection(fixtureMembers.updateFireContact)
        return { ...selected, binding: { ...selected.binding as PersistedOperationBinding,
          input: { id: { kind: 'parameter', parameterId: 'profile', path: ['profile', 'record', 'id'] } } } }
      } },
    ],
  },
  [fixturePages.fireDetail]: { name: () => fixtureText('fire'), objectTypes: ['test-fire-archive'], component: FirePage },
}
export const propertyFixturePages: Record<string, ObjectPageDefinition> = {
  [fixturePages.property]: { name: () => fixtureText('property'), objectTypes: ['space'],
    businessProfile: { providerId: 'object-type-bindings', profileKeys: ['test-property-profile'] },
    component: defineAsyncComponent(() => import('./SpaceProfilePageFixture.vue')) },
}
export const facilityFixturePages: Record<string, ObjectPageDefinition> = {
  [fixturePages.facility]: { name: () => fixtureText('facility'), objectTypes: ['space'],
    businessProfile: { providerId: 'test-facility-overview', profileKeys: ['facility-overview'] },
    component: defineAsyncComponent(() => import('./FacilityOverviewPageFixture.vue')),
    headerItems: [{ id: 'count', kind: 'operation', selection: () => selection(fixtureMembers.facilityQuery) }] },
}
