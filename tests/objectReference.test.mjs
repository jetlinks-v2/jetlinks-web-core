import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { transformSync } from 'esbuild'
import * as vue from 'vue'

const require = createRequire(import.meta.url)
const root = resolve(import.meta.dirname, '../src/object-capability')
function load(file, overrides = {}, cache = new Map()) {
  if (cache.has(file)) return cache.get(file)
  const module = { exports: {} }
  new Function('require', 'module', 'exports', transformSync(readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs' }).code)(id => {
    if (id in overrides) return overrides[id]
    return id.startsWith('.') ? load(resolve(dirname(file), `${id}.ts`), overrides, cache) : require(id)
  }, module, module.exports)
  cache.set(file, module.exports)
  return module.exports
}
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await vue.nextTick() } }
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
function mount(t, api, initial = {}) {
  const props = vue.reactive({ reference: { targetType: 'device' }, value: null, ...initial })
  const { useObjectReferenceOptions } = load(resolve(root, 'useObjectReferenceOptions.ts'), {
    './api': { objectCapabilitiesApi: () => api }, '../data-capability/request': { useDataCapabilityRequest: () => ({}) }
  })
  const scope = vue.effectScope(), state = scope.run(() => useObjectReferenceOptions(() => props))
  t.after(() => scope.stop())
  return { props, state }
}

test('reference options retain string IDs, missing saved targets and retry the failed page', async t => {
  const id = '2056924084996218880', calls = []; let fail = true
  const h = mount(t, {
    objects: async () => [],
    queryObjects: async (type, query) => {
      calls.push(query)
      if (query.pageIndex === 1 && fail) { fail = false; throw Error('unavailable') }
      return { data: query.pageIndex ? [{ id: 'last', name: 'Last' }] : Array.from({ length: 50 }, (_, i) => ({ id: `${i}`, name: `Device ${i}` })), total: 51 }
    }
  }, { value: id })
  await flush()
  assert.equal(h.state.options.value[0].value, id)
  assert.equal(h.state.options.value[0].disabled, true)
  assert.equal(h.state.hasMore.value, true)
  await h.state.load(); assert.equal(h.state.error.value, 'unavailable')
  await h.state.load()
  assert.deepEqual(calls.map(call => call.pageIndex), [0, 1, 1])
  assert.equal(h.state.options.value.at(-1).value, 'last')
  assert.equal(h.props.value, id, 'loading never rewrites the source value')
  assert.equal(h.state.hasMore.value, false)
})

test('late target and search responses cannot replace the current authorized candidates', async t => {
  const pending = []
  const h = mount(t, { objects: async () => [], queryObjects: async (type, query, signal) => {
    const task = deferred(); pending.push({ ...task, type, query, signal }); return task.promise
  } })
  h.props.reference.targetType = 'user'; await flush()
  assert.equal(pending[0].signal.aborted, true)
  pending[1].resolve({ data: [{ id: 'U1', name: 'Person' }], total: 1 }); await flush()
  pending[0].resolve({ data: [{ id: 'D1', name: 'Wrong type' }], total: 1 }); await flush()
  assert.deepEqual(h.state.options.value.map(option => option.value), ['U1'])
  h.state.search('first'); h.state.search('second')
  pending[3].resolve({ data: [{ id: 'U2', name: 'Second' }], total: 1 }); await flush()
  pending[2].resolve({ data: [{ id: 'U3', name: 'First' }], total: 1 }); await flush()
  assert.deepEqual(h.state.options.value.map(option => option.value), ['U2'])
  assert.equal(pending[3].query.terms[0].value, '%second%')
  h.props.reference.targetType = ''; await flush()
  assert.equal(h.state.loading.value, false)
  assert.equal(h.state.options.value.length, 0)
})

const property = { providerId: 'source', id: 'display' }
const metadata = { id: 'display', name: 'Display', valueType: { type: 'boolean' } }
const { readReferenceDisplay, resolveReferenceDisplays } = load(resolve(root, 'referenceDisplay.ts'))
test('display reads use declared provider and deduplicate targets without altering identity or zero/false', async () => {
  const calls = []
  const api = {
    models: async () => [{ providerId: 'source', name: 'Source', metadata: { properties: [metadata] } }],
    properties: async (object, provider, keys) => { calls.push([object, provider, keys]); return [{ property: 'display', value: object.id === 'A' ? 0 : false }] }
  }
  const values = await resolveReferenceDisplays([
    { items: [{ type: 'sample', id: 'A', name: 'Alpha' }, { type: 'sample', id: 'B', name: 'Beta' }], displayProperty: property },
    { items: [{ type: 'sample', id: 'A', name: 'Alpha' }], displayProperty: property }
  ], api)
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0], [{ type: 'sample', id: 'A' }, 'source', ['display']])
  assert.deepEqual(values[0].items.map(item => [item.id, item.name, item.display.value]), [['A', 'Alpha', 0], ['B', 'Beta', false]])
})

test('missing, password, failed or cancelled display reads retain the original object label', async () => {
  let reads = 0
  for (const properties of [[], [{ ...metadata, valueType: { type: 'password' } }]]) {
    const result = await readReferenceDisplay('sample', ['A'], property, { models: async () => [{ providerId: 'source', metadata: { properties } }], properties: async () => { reads++; return [] } })
    assert.equal(result.size, 0)
  }
  assert.equal(reads, 0)
  const api = { models: async () => [{ providerId: 'source', metadata: { properties: [metadata] } }], properties: async () => { throw Error('denied') } }
  const [result] = await resolveReferenceDisplays([{ items: [{ type: 'sample', id: 'A', name: 'Alpha' }], displayProperty: property }], api)
  assert.equal(result.items[0].name, 'Alpha'); assert.equal(result.items[0].displayUnavailable, true)
  const controller = new AbortController(); controller.abort()
  assert.equal((await readReferenceDisplay('sample', ['A'], property, api, controller.signal)).size, 0)
})

test('semantic icons use explicit reference declarations rather than names', () => {
  const { getObjectMemberIcon } = load(resolve(root, '../components/IconValue/objectMemberIcons.ts'))
  const member = { ref: { kind: 'property', id: 'deviceId' }, metadata: { valueType: { type: 'string' } } }
  assert.equal(getObjectMemberIcon(member), 'FontSizeOutlined')
  member.metadata.expands = { reference: { targetType: 'device' } }
  assert.equal(getObjectMemberIcon(member), 'LinkOutlined')
  assert.equal(getObjectMemberIcon('REFERENCE'), 'LinkOutlined')
  assert.equal(getObjectMemberIcon('long'), 'FieldNumberOutlined')
})
