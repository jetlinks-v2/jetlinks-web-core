import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { resolve } from 'node:path'

const result = await build({
  entryPoints: [resolve(import.meta.dirname, '../src/object-capability/modelMapping.ts')],
  write: false, bundle: true, platform: 'node', format: 'esm',
  plugins: [{ name: 'platform', setup(loader) {
    loader.onResolve({ filter: /^(@jetlinks-web\/utils|\.\/api)$/ },
      () => ({ path: 'fixture', namespace: 'stub' }))
    loader.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: `
      export const randomString = () => 'new-mapping'
      export const objectCapabilitiesApi = ({request}) => ({ models: request.models })
    ` }))
  }}],
})
const { mappingDraft, mappedMember, matchesMember, saveMapping, readMapping } = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
const gateway = { type: 'device', id: 'gateway' }
const reading = { ref: { kind: 'property', id: 'volume' } }
const sensor = { ref: { kind: 'property', id: 'channel.3', type: 'device', providerId: 'native' } }
const action = { id: 'command', memberId: 'volume', source: { kind: 'deviceFunction' } }
const old = { id: 'original', memberId: 'volume', source: { kind: 'deviceProperty' } }
const binding = { members: [old, action], effectiveMembers: [old, action], modelRevision: 3, revision: 6,
  productBindingId: 'product', productRevision: 4, customFields: { note: 'keep' } }

test('editing one property retains a same-name action, the old identity and confirmed template', () => {
  const draft = mappingDraft(binding, reading, gateway, sensor)
  assert.equal(draft.members.length, 2)
  assert.deepEqual(mappedMember(draft.members, reading), { id: 'original', memberId: 'volume', source: {
    objectType: 'device', objectId: 'gateway', providerId: 'native', memberId: 'channel.3', kind: 'property',
  } })
  assert.equal(draft.members[1], action)
  assert.equal(draft.modelRevision, 3)
  assert.equal(draft.productBindingId, 'product')
  assert.equal(draft.productRevision, 4)
  assert.equal('customFields' in draft, false)
  assert.equal('effectiveMembers' in draft, false)
  assert.equal(binding.members[0], old)
})
test('clear only removes the explicit mapping, and cannot delete the inherited member', () => {
  assert.deepEqual(mappingDraft(binding, reading).members, [action])
  assert.throws(() => mappingDraft({ ...binding, members: [] }, reading))
  assert.throws(() => mappingDraft(binding, reading, gateway, { ref: { ...sensor.ref, kind: 'action' } }))
})
test('uses the declared source type and rejects incompatible property types or units', async () => {
  const source = { type: 'collector', id: 'station-1' }
  const subject = { type: 'asset', id: 'asset-1' }
  const property = (id, type, unit) => ({ id, valueType: { type, unit }, expands: { objectSampleAccess: true } })
  const api = {
    get: async path => ({ status: 200, result: path.endsWith('/_model')
      ? { properties: [property('volume', 'double', 'm³')] }
      : { ...binding, objectType: 'asset', objectId: 'asset-1', businessTypeId: 'meter', enabled: true } }),
    models: async (type, id) => {
      assert.equal(type, source.type)
      assert.equal(id, source.id)
      return [
        { providerId: 'business-type:meter', metadata: { properties: [property('projected', 'double', 'm³')] } },
        { providerId: 'offline', status: 'unavailable', metadata: { properties: [property('offline', 'double', 'm³')] } },
        { providerId: 'readings', metadata: { properties: [
        property('counter', 'double', 'm³'), property('pressure', 'double', 'kPa'), property('status', 'boolean'),
      ] } }]
    },
  }
  const { members, sources } = await readMapping(api, { subject, source }, 'meter', new AbortController().signal)
  assert.equal(members[0].ref.providerId, 'business-type:meter')
  const compatible = sources.filter(item => matchesMember(members[0], item))
  assert.deepEqual(compatible.map(item => item.ref.id), ['counter'])
  const draft = mappingDraft(binding, members[0], source, compatible[0])
  assert.equal(mappedMember(draft.members, members[0]).source.objectType, 'collector')
  assert.throws(() => mappingDraft(binding, members[0], undefined, compatible[0]))
})
test('save submits the draft once with its original revision and never retries a rejection', async () => {
  const draft = mappingDraft(binding, reading, gateway, sensor)
  for (const status of [200, 400, 403, 409]) {
    const writes = []
    const request = {
      put: async (url, data) => {
        writes.push({ url, data })
        return { status, result: status === 200 ? { revision: 7 } : undefined }
      },
    }
    const saving = saveMapping(request, binding.revision, draft)
    if (status === 200) assert.equal((await saving).revision, 7)
    else await assert.rejects(saving)
    assert.deepEqual(writes, [{ url: '/relation/type-bindings', data: { binding: draft, revision: 6 } }])
  }
})

test('rejects a stale response and does not mistake a query for a command', async () => {
  const command = { ref: { kind: 'action', id: 'volume' } }
  assert.equal(mappedMember(binding.members, command), action)
  assert.equal(mappedMember(binding.members, { ref: { kind: 'query', id: 'volume' } }), undefined)
  const request = {
    put: async () => ({ status: 200, result: { revision: binding.revision } }),
  }
  await assert.rejects(saveMapping(request, binding.revision, binding))
})

test('metric and device mappings retain their member kind and unknown sources do not match', () => {
  const metric = { ...old, source: { kind: 'metricOutput' } }
  const unknown = { ...old, source: { kind: 'unknown' } }
  assert.equal(mappedMember([unknown, action, metric], reading), metric)
  assert.equal(mappedMember([unknown, metric], { ref: { ...reading.ref, kind: 'action' } }), undefined)
})
