import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope } from 'vue'
import { flush } from './helpers/componentRuntime.mjs'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const { objectPresentationRegistry } = createDashboardLoader()('object-capability/presentations.ts')
const registry = objectPresentationRegistry([
  { typeId: 'device', fields: [], directorySearchById: true },
  { typeId: 'sensor', fields: [], directorySearchById: true },
  { typeId: 'area', fields: [] },
])

function options(t, input, api) {
  const { useObjectReferenceOptions } = createDashboardLoader({
    './api': { objectCapabilitiesApi: () => api },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
  })('object-capability/useObjectReferenceOptions.ts')
  const scope = effectScope()
  t.after(() => scope.stop())
  const searchById = registry.get(input.reference.targetType)?.directorySearchById
  return scope.run(() => useObjectReferenceOptions(() => ({ ...input, searchById })))
}

test('device references group name or exact ID in a single paged query and keep distinct IDs', async t => {
  const calls = [], id = '2056924084996218880'
  const state = options(t, { reference: { targetType: 'device' } }, {
    async queryObjects(type, query) {
      calls.push({ type, query })
      const first = { id, name: '一层电表', productName: '计量终端' }
      return { total: 51, data: query.pageIndex ? [first, { ...first, id: 'EM-02' }] : [first] }
    },
  })
  await flush()
  state.search('  ' + id + ' ')
  await flush()
  await state.load()
  assert.equal(calls.length, 3)
  assert.deepEqual(calls[0].query.terms, [])
  for (const [index, call] of calls.slice(1).entries()) {
    assert.equal(call.type, 'device')
    assert.equal(call.query.pageIndex, index)
    assert.equal(call.query.pageSize, 50)
    assert.deepEqual(call.query.terms, [{ terms: [
      { column: 'name', termType: 'like', value: '%' + id + '%' },
      { type: 'or', column: 'id', termType: 'eq', value: id },
    ] }])
  }
  assert.deepEqual(state.options.value.map(o => o.value), [id, 'EM-02'])
  assert.equal(state.options.value[0].row.productName, '计量终端')
  assert.equal(state.hasMore.value, false)
})

test('searching for an ID does not extend the current reference or usage scope', async t => {
  const calls = []
  const selection = { usageId: 'workflow', businessTypeId: 'facility' }
  const api = {
    queryObjects() { calls.push('unscoped') },
    async usageObjects(query) {
      calls.push(query)
      return { data: [] }
    },
  }
  const current = options(t, {
    reference: { targetType: 'device', matchCurrent: true },
    current: { type: 'device', id: 'A', name: '一层电表' },
  }, api)
  const scoped = options(t, {
    reference: { targetType: 'device' }, selection,
  }, api)
  current.search('B')
  scoped.search('B')
  await flush()
  assert.deepEqual(current.options.value, [])
  assert.deepEqual(scoped.options.value, [])
  assert.deepEqual(calls, [undefined, 'B'].map(keyword => ({
    ...selection, objectType: 'device', cursor: undefined, keyword,
  })))
})

test('directory owners opt into ID search without changing other sources', async t => {
  const calls = []
  const api = { async queryObjects(type, query) {
    if (query.terms.length) calls.push([type, query.terms])
    return { data: [], total: 0 }
  } }
  for (const targetType of ['sensor', 'area', 'unknown']) {
    const state = options(t, { reference: { targetType } }, api)
    state.search('A')
  }
  await flush()
  const name = { column: 'name', termType: 'like', value: '%A%' }
  assert.deepEqual(calls, [
    ['sensor', [{ terms: [name, { type: 'or', column: 'id', termType: 'eq', value: 'A' }] }]],
    ['area', [name]],
    ['unknown', [name]],
  ])
})
