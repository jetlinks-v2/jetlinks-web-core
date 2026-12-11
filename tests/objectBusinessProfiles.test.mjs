import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope, nextTick, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const { objectBusinessProfileKey } = createDashboardLoader()('object-capability/business-profiles.ts')
const { useObjectBusinessProfiles } = createDashboardLoader({
  '../../api/object-business-profiles': { objectBusinessProfilesApi: {} },
})('components/ObjectPage/useObjectBusinessProfiles.ts')
const object = { type: 'space', id: 'community' }
const profile = id => ({ id, object, providerId: 'object-type-bindings', profileKey: id, name: id, available: true,
  typeBinding: { businessTypeId: id, revision: 1, modelRevision: 1, properties: [{ id: 'customFields.spec.contact', name: 'Contact', valueType: { type: 'string' } }],
  writeFields: ['customFields.spec.contact'], values: { customFields: { spec: { contact: id } } } } })
const flush = async () => { await nextTick(); await nextTick() }

test('same local instance IDs from different providers retain separate state', async t => {
  const entries = ['property', 'fire'].map(providerId => ({ id: 'same-id', object, providerId, profileKey: 'archive',
    name: 'Archive', available: true, record: { type: providerId, id: 'record' } }))
  const scope = effectScope(); t.after(() => scope.stop())
  const source = { list: async () => entries, patch: async () => { throw new Error('domain action required') } }
  const state = scope.run(() => useObjectBusinessProfiles(ref(object), source)); await flush()
  assert.equal(state.profiles.value.length, 2)
  state.setDirty(entries[0], true); state.setDirty(entries[1], true)
  await state.load()
  assert.equal(state.dirty.value.size, 2)
  state.setDirty(entries[0], false)
  assert.deepEqual([...state.dirty.value], [objectBusinessProfileKey(entries[1])])
})

test('the type application transport sends logical changes and accepts canonical values', async () => {
  const calls = []
  const { objectBusinessProfilesApi } = createDashboardLoader({ '@jetlinks-web/core': { request: {
    patch: async (url, payload) => { calls.push({ url, payload }); return { status: 200,
      result: { revision: 2, values: { spec: { contact: 'canonical' } } } } },
  } } })('api/object-business-profiles.ts')
  const saved = await objectBusinessProfilesApi.patch(object, profile('property'), { customFields: { spec: { contact: 'input' } } })
  assert.deepEqual(calls[0].payload, { expectedRevision: 1, changes: { spec: { contact: 'input' } } })
  assert.deepEqual(saved, { revision: 2, values: { customFields: { spec: { contact: 'canonical' } } } })
})

test('refresh during a pending write cannot discard its committed receipt', async t => {
  let complete
  const source = { list: async () => [profile('property')], patch: () => new Promise(resolve => { complete = resolve }) }
  const scope = effectScope(); t.after(() => scope.stop())
  const state = scope.run(() => useObjectBusinessProfiles(ref(object), source)); await flush()
  const writing = state.save(state.profiles.value[0], { customFields: { spec: { contact: 'new' } } })
  await state.load()
  source.list = async () => [state.profiles.value[0]]
  const receipt = { revision: 2, values: { customFields: { spec: { contact: 'canonical' } } } }
  complete(receipt)
  assert.deepEqual(await writing, receipt)
  assert.equal(state.profiles.value[0].typeBinding.revision, 2)
  assert.equal(state.profiles.value[0].typeBinding.values.customFields.spec.contact, 'canonical')
})

test('a stale failed read cannot clear a later successful save', async t => {
  let rejectRead, calls = 0
  const saved = { ...profile('property'), typeBinding: { ...profile('property').typeBinding, revision: 2 } }
  const source = { list: async () => ++calls === 2 ? new Promise((_resolve, reject) => { rejectRead = reject })
    : [calls > 2 ? saved : profile('property')], patch: async () => ({ revision: 2, values: saved.typeBinding.values }) }
  const scope = effectScope(); t.after(() => scope.stop())
  const state = scope.run(() => useObjectBusinessProfiles(ref(object), source)); await flush()
  const reading = state.load()
  await state.save(state.profiles.value[0], {})
  rejectRead(Object.assign(new Error('old denial'), { status: 403 })); await reading
  assert.equal(state.profiles.value[0].typeBinding.revision, 2)
  assert.equal(state.error.value, '')
})

test('saving one profile preserves the other owner and revocation removes its draft', async t => {
  let saved = [profile('property'), profile('fire')]
  const calls = []
  const source = { list: async () => structuredClone(saved), patch: async (object, entry, patch) => {
    calls.push([object, entry.id, patch])
    saved = saved.map(item => item.id === entry.id ? { ...item, typeBinding: { ...item.typeBinding, revision: 2, values: patch } } : item)
    return { revision: 2, values: patch }
  } }
  const scope = effectScope(); t.after(() => scope.stop())
  const state = scope.run(() => useObjectBusinessProfiles(ref(object), source))
  await flush()
  const fire = state.profiles.value[1]
  state.setDirty(state.profiles.value.find(item => item.id === 'fire'), true)
  await state.save(state.profiles.value[0], { customFields: { spec: { contact: 'updated' } } })
  assert.equal(state.profiles.value[1], fire)
  assert.equal(state.dirty.value.has(objectBusinessProfileKey(profile('fire'))), true)
  assert.deepEqual(calls[0], [object, 'property', { customFields: { spec: { contact: 'updated' } } }])
  saved = saved.filter(item => item.id !== 'fire')
  await state.save(state.profiles.value[0], { customFields: { spec: { contact: 'again' } } })
  assert.equal(state.profiles.value.some(item => item.id === 'fire'), false)
  assert.equal(state.dirty.value.has(objectBusinessProfileKey(profile('fire'))), false)
})

test('a committed receipt survives refresh failure without reporting a failed write', async t => {
  let failing = false, writes = 0
  const source = { list: async () => { if (failing) throw new Error('refresh offline'); return [profile('property'), profile('fire')] },
    patch: async (_object, entry, values) => { writes++; failing = true; return { revision: entry.typeBinding.revision + 1, values } } }
  const scope = effectScope(); t.after(() => scope.stop())
  const state = scope.run(() => useObjectBusinessProfiles(ref(object), source)); await flush()
  state.setDirty(state.profiles.value.find(item => item.id === 'property'), true); state.setDirty(state.profiles.value.find(item => item.id === 'fire'), true)
  await state.save(state.profiles.value[0], { customFields: { spec: { contact: 'committed' } } })
  assert.equal(writes, 1)
  assert.equal(state.profiles.value[0].typeBinding.revision, 2)
  assert.equal(state.profiles.value[0].typeBinding.values.customFields.spec.contact, 'committed')
  assert.equal(state.dirty.value.has(objectBusinessProfileKey(profile('property'))), false)
  assert.equal(state.dirty.value.has(objectBusinessProfileKey(profile('fire'))), true)
  assert.equal(state.refreshFailed.value, true)
  assert.equal(state.error.value, 'refresh offline')
})

test('overlapping saves cannot let an older refresh overwrite a newer receipt', async t => {
  let calls = 0
  const refreshes = []
  const initial = [profile('property'), profile('fire')]
  const source = { list: async () => ++calls === 1 ? structuredClone(initial) : new Promise(resolve => refreshes.push(resolve)),
    patch: async (_object, entry, values) => ({ revision: entry.typeBinding.revision + 1, values }) }
  const scope = effectScope(); t.after(() => scope.stop())
  const state = scope.run(() => useObjectBusinessProfiles(ref(object), source)); await flush()
  const first = state.save(state.profiles.value[0], { customFields: { spec: { contact: 'A' } } }); await flush()
  const second = state.save(state.profiles.value[1], { customFields: { spec: { contact: 'B' } } }); await flush()
  const committed = structuredClone(state.profiles.value)
  refreshes[1](committed); await second
  refreshes[0]([committed[0], initial[1]]); await first
  assert.equal(state.profiles.value[1].typeBinding.revision, 2)
  assert.equal(state.profiles.value[1].typeBinding.values.customFields.spec.contact, 'B')
})

test('late object requests cannot overwrite the new context and access denial clears protected data', async t => {
  const resolvers = []
  let denied = false
  const source = { list: object => denied ? Promise.reject(Object.assign(new Error('denied'), { status: 403 }))
    : new Promise(resolve => resolvers.push([object, resolve])), patch: async () => {} }
  const selected = ref(object), scope = effectScope(); t.after(() => scope.stop())
  const state = scope.run(() => useObjectBusinessProfiles(selected, source))
  selected.value = { type: 'space', id: 'other' }; await flush()
  resolvers[1][1]([{ ...profile('other-profile'), object: selected.value }]); await flush()
  resolvers[0][1]([profile('old-profile')]); await flush()
  assert.equal(state.profiles.value[0].id, 'other-profile')
  state.setDirty(state.profiles.value.find(item => item.id === 'other-profile'), true); denied = true
  await state.load()
  assert.deepEqual(state.profiles.value, [])
  assert.equal(state.dirty.value.size, 0)
})
