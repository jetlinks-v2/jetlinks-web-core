import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
const { objectPresentationRegistry, objectPresentation, objectMemberPresentation, objectValuePresentation, objectLinkPresentation } = createDashboardLoader()('object-capability/presentations.ts')
const ref = { providerId: 'source', kind: 'query', id: 'result' }
const source = { ref, component: { name: 'source' } }, root = { ref, component: { name: 'root' } }, target = { ref, component: { name: 'target' } }

test('semantic draft editors share the read presentation and ambiguous registration falls back', () => {
  const value = { semanticType: 'measurement', renderer: 'test/measurement' }
  const registry = objectPresentationRegistry([{ typeId: '*', fields: [], values: [value] }])
  assert.equal(objectValuePresentation('unknown', ['measurement'], registry), value)
  assert.equal(objectValuePresentation('unknown', ['unknown'], registry), undefined)
  for (const values of [[value, { ...value }], [{ ...value }, value]]) {
    const conflicting = objectPresentationRegistry([{ typeId: '*', fields: [], values }])
    assert.equal(objectValuePresentation('unknown', ['measurement'], conflicting), undefined)
  }
})

test('member resolution uses the selected target type, with source defaults for unregistered types', () => {
  const registry = objectPresentationRegistry([
    { typeId: '*', fields: [], members: [source] },
    { typeId: 'root', fields: [], members: [root] },
    { typeId: 'target', fields: [], members: [target] }
  ])
  assert.equal(objectMemberPresentation({ ...ref, type: 'target' }, registry), target)
  assert.equal(objectMemberPresentation({ ...ref, type: 'root' }, registry), root)
  assert.equal(objectMemberPresentation({ ...ref, type: 'other' }, registry), source)
})

test('relation content uses canonical direction, selected category and order-independent tuple conflicts', () => {
  const relation = { objectType: 'device', id: 'assigned', targetType: 'plan' }
  const common = { relation, component: {} }, water = { relation, component: {} }
  const entries = [{ typeId: '*', fields: [], links: [common] },
    { typeId: 'device', businessTypes: ['water'], fields: [], links: [water] }]
  const object = { type: 'device', id: 'D1' }, link = { relationId: 'assigned', related: { type: 'plan', id: 'P1' } }
  assert.equal(objectLinkPresentation(object, link, objectPresentationRegistry(entries)), common)
  assert.equal(objectLinkPresentation(object, link, objectPresentationRegistry(entries, 'water')), water)
  assert.equal(objectLinkPresentation(link.related, { relationId: 'assigned', reverse: true, related: object }, objectPresentationRegistry(entries)), common)
  const duplicate = { ...common, relation: { targetType: 'plan', id: 'assigned', objectType: 'device' } }
  for (const links of [[common, duplicate], [duplicate, common]]) {
    assert.equal(objectLinkPresentation(object, link, objectPresentationRegistry([{ typeId: '*', fields: [], links }])), undefined)
  }
})

test('contributions preserve directory and detail ownership while merging independent fields and queries', () => {
  const directory = { mode: 'tree', load() {} }, detail = { component: {} }, record = { component: {} }
  const registry = objectPresentationRegistry([
    { typeId: 'asset', fields: [{ key: 'state' }], directory, detail },
    { typeId: 'asset', fields: [{ key: 'alarmCount' }], queries: { alarms: {} }, record }
  ])
  const merged = objectPresentation('asset', registry)
  assert.equal(merged.directory, directory)
  assert.equal(merged.detail, detail)
  assert.equal(merged.record, record)
  assert.deepEqual(merged.fields.map(field => field.key), ['state', 'alarmCount'])
  assert.deepEqual(Object.keys(merged.queries), ['alarms'])
})

test('equal contributions fail independently of loading order instead of silently replacing an owner', () => {
  const a = { typeId: 'asset', fields: [{ key: 'name' }], record: { component: {} }, members: [root] }
  const b = { typeId: 'asset', fields: [{ key: 'name' }], record: { component: {} }, members: [target] }
  for (const entries of [[a, b], [b, a]]) {
    const merged = objectPresentation('asset', objectPresentationRegistry(entries))
    assert.deepEqual(merged.fields, [])
    assert.equal(merged.record, undefined)
    assert.deepEqual(merged.members, [])
  }
})
