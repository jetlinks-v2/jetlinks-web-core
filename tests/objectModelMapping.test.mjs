import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { effectScope, shallowReactive } from 'vue'
import { resolve } from 'node:path'

const result = await build({
  stdin: { resolveDir: resolve(import.meta.dirname, '../src/object-capability'),
    contents: "export * from './modelMapping'; export * from './useObjectModelMapping'" },
  write: false, bundle: true, platform: 'node', format: 'esm',
  plugins: [{ name: 'platform', setup(loader) {
    loader.onResolve({ filter: /^vue$/ }, () => ({
      path: pathToFileURL(createRequire(import.meta.url).resolve('vue')).href, external: true,
    }))
    loader.onResolve({ filter: /^(vue-i18n|@jetlinks-web\/utils|\.\/api)$/ },
      () => ({ path: 'fixture', namespace: 'stub' }))
    loader.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: `
      export const useI18n = () => ({ locale: { value: 'zh' }, t: key => key })
      export const randomString = () => 'new-mapping'
      export const objectCapabilitiesApi = ({request}) => ({ models: request.models, objects: request.objects })
    ` }))
  }}],
})

const { mappingDraft, mappedMember, matchesMember, sameMapping, saveMapping, readMapping, useObjectModelMapping } = await import(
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

async function editor(t) {
  const subject = { type: 'facility', id: 'a' }
  const property = id => ({ id, name: 'Water', valueType: { type: 'double', unit: 'm³' }, expands: { objectSampleAccess: true } })
  const command = id => ({ id, name: 'Valve', expands: { functionKind: 'action' }, inputs: [] })
  const stored = { ...binding, objectType: subject.type, objectId: subject.id, businessTypeId: 'meter',
    enabled: true, members: [], effectiveMembers: [] }
  const writes = []
  let status = 200, saved = 0
  const request = {
    get: async path => ({ status: 200, result: path.endsWith('/_model')
      ? { properties: [property('same')], functions: [command('same')] } : { ...stored } }),
    objects: async (_, ids) => ids.map(id => ({ id, name: 'Saved device' })),
    models: async (_, id) => [{ providerId: 'native', name: 'Sensor', metadata: id === gateway.id
      ? { properties: [property('left'), property('right')] } : { functions: [command('open')] } }],
    put: async (_, payload) => {
      writes.push(payload)
      return { status, result: { revision: payload.revision + 1 } }
    },
  }
  const props = shallowReactive({ target: { subject, source: gateway }, types: [{ id: 'meter' }], request })
  const scope = effectScope()
  t.after(() => scope.stop())
  const state = scope.run(() => useObjectModelMapping(props, () => { saved++ }))
  await new Promise(resolve => setImmediate(resolve))
  return { state, writes, stored, props, status: value => { status = value }, saved: () => saved }
}

test('an empty historical model previews new members and only an explicit save adopts the new revision', async t => {
  const { state, props, stored, writes } = await editor(t)
  delete stored.productBindingId
  delete stored.productRevision
  delete stored.customFields
  const get = props.request.get
  props.types = [{ id: 'meter', name: 'Meter', revision: 4 }]
  props.request = { ...props.request, get: async (path, params) =>
    path.endsWith('/_model') && params.modelRevision === 3
      ? { status: 200, result: { properties: [], functions: [], events: [] } }
      : get(path) }
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.data.value.preview, 4)
  assert.equal(state.data.value.binding.modelRevision, 3)
  await state.submit()
  assert.equal(writes.length, 0)
  const row = state.groups.value[0].rows[0]
  state.choose(row.member, row.options[0].item)
  await state.submit()
  assert.equal(writes.length, 1)
  assert.equal(writes[0].binding.modelRevision, 4)
  assert.equal(writes[0].revision, stored.revision)
  props.readonly = true
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.data.value.preview, undefined)
  assert.equal(state.groups.value.length, 0)
})

test('current members, mappings, inheritance, templates and custom fields keep the applied revision', async () => {
  const subject = { type: 'facility', id: 'a' }
  for (const extra of [{ inherited: true }, { productBindingId: 'product' }, { members: [old] },
    { effectiveMembers: [old] }, { customFields: { note: 'keep' } }, { existing: true }]) {
    const request = {
      get: async (path, params) => {
        if (!path.endsWith('/_model')) return { status: 200, result: {
          objectType: subject.type, objectId: subject.id, businessTypeId: 'meter',
          modelRevision: 3, enabled: true, members: [], ...extra,
        } }
        assert.equal(params.modelRevision, 3)
        return { status: 200, result: extra.existing ? { events: [{ id: 'alarm' }] } : {} }
      },
    }
    const result = await readMapping(request, { subject }, 'meter', new AbortController().signal, 4)
    assert.equal(result.preview, undefined)
  }
})

test('field comparison ignores key order but preserves literal path segments and legacy direct events', () => {
  const source = { kind: 'event', memberId: 'alarm', objectType: 'device', objectId: 'a', providerId: 'native' }
  const legacy = { source: { ...source, kind: 'deviceEvent' } }
  const mapping = { source, fields: { code: ['raw', 'id.1'], count: ['count'] } }
  assert.equal(sameMapping(legacy, { source, fields: {} }), true)
  assert.equal(sameMapping(mapping, { ...legacy, fields: { count: ['count'], code: ['raw', 'id.1'] } }), true)
  assert.equal(sameMapping(mapping, { source, fields: { count: ['count'], code: ['raw.id', '1'] } }), false)
  assert.equal(sameMapping(mapping, { source, fields: { count: ['count'], code: ['id.1', 'raw'] } }), false)
})

test('event candidates treat a missing level as ordinary and retain explicit notification levels', () => {
  const event = level => ({ ref: { kind: 'event', id: 'alarm' }, metadata: {
    valueType: { type: 'object' }, expands: level ? { level } : undefined,
  } })
  assert.equal(matchesMember(event(), event('ordinary')), true)
  assert.equal(matchesMember(event('ordinary'), event()), true)
  assert.equal(matchesMember(event('warn'), event('warn')), true)
  assert.equal(matchesMember(event(), event('warn')), false)
  assert.equal(matchesMember(event('warn'), event('urgent')), false)
})

test('event-only models use a compatible notification from an eligible relation without a control review', async t => {
  const { state, props, stored, writes } = await editor(t)
  const fields = [{ id: 'code', valueType: { type: 'string' } }, { id: 'count', valueType: { type: 'int' } }]
  const event = { id: 'alarm', valueType: { type: 'object', properties: fields } }
  const provider = (providerId, events) => ({ providerId, metadata: { events } })
  props.request = { ...props.request,
    get: async path => ({ status: 200, result: path.endsWith('/_model') ? { events: [event] } : stored }),
    models: async () => [
      provider('business-type:meter', [event]),
      { ...provider('offline', [event]), status: 'unavailable' },
      provider('derived', [{ ...event, expands: { metricUpdates: { eventType: 'report' } } }]),
      provider('warning', [{ ...event, expands: { level: 'warn' } }]),
      provider('sensor', [
        { id: 'value', valueType: { type: 'double' } },
        { id: 'other', valueType: { type: 'object', properties: [...fields].reverse() } },
        { ...event, id: 'alarmRaised', name: 'Alarm' },
      ]),
    ],
  }
  props.target = { subject: props.target.subject, source: { ...gateway, mappingKinds: ['property'] } }
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(state.groups.value.map(group => group.kind), ['event'])
  assert.equal(state.groups.value[0].source, undefined)
  await state.chooseSource('event', { ...gateway, relationId: 'controls', mappingKinds: ['action'] })
  assert.equal(state.groups.value[0].source, undefined)
  await state.chooseSource('event', { ...gateway, relationId: 'observes', mappingKinds: ['property', 'event'] })
  const [row] = state.groups.value[0].rows
  assert.deepEqual(row.options.map(item => item.label), ['other', 'Alarm'])
  assert.ok(row.options[0].fields)
  assert.equal(row.single, false)
  assert.equal(row.options[1].description, 'components.ObjectModelMapping.checkEvent')
  assert.equal(writes.length, 0)
  state.choose(row.member, row.options[1].item)
  await state.submit()
  assert.equal(state.reviewing.value, false)
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].binding.members, [{
    id: 'new-mapping', memberId: 'alarm', relationId: 'observes',
    source: { objectType: 'device', objectId: gateway.id, providerId: 'sensor', kind: 'event', memberId: 'alarmRaised' },
  }])
})

async function fieldEditor(t) {
  const fixture = await editor(t)
  const { state, props, stored } = fixture
  const event = (id, properties) => ({ id, valueType: { type: 'object', properties } })
  const code = { id: 'code', name: 'Code', valueType: { type: 'string', expands: { required: true } } }
  const count = { id: 'count', valueType: { type: 'long' } }
  const target = event('alarm', [code, count])
  const source = event('alarm', [
    { id: 'raw/value', name: 'Result', valueType: { type: 'object', properties: [
      { id: 'code.1', name: 'Number', valueType: { type: 'string' } },
      { id: 'other', name: 'Reference', valueType: { type: 'string' } },
    ] } },
    { id: 'count', valueType: { type: 'int' } },
    { id: 'weight', valueType: { type: 'long', unit: 'kg' } },
    { id: 'ratio', valueType: { type: 'double' } },
  ])
  props.request = { ...props.request,
    get: async path => ({ status: 200, result: path.endsWith('/_model') ? { events: [target] } : { ...stored } }),
    models: async (_, id) => [{ providerId: 'native', metadata: { events: id === gateway.id
      ? [source, event('incompatible', [count])] : [target] } }],
  }
  await new Promise(resolve => setImmediate(resolve))
  return { ...fixture, row: () => state.groups.value[0].rows[0] }
}

test('nested event fields preserve literal path segments, optional omissions and lossless widening', async t => {
  const { state, row, writes } = await fieldEditor(t)
  assert.equal(row().options.length, 1)
  assert.equal(row().single, false)
  state.choose(row().member, row().options[0].item)
  const [code, count] = row().fieldRows
  assert.equal(code.required, true)
  assert.equal(code.value, undefined)
  assert.deepEqual(code.options.map(item => item.label), ['Result / Number', 'Result / Reference'])
  assert.deepEqual(count.options.map(item => item.path), [['count']])
  assert.equal(count.selected, 'count')
  assert.equal(state.incomplete.value, true)
  await state.submit()
  assert.equal(writes.length, 0)
  state.chooseField(row(), 'code', code.options[0].value)
  assert.equal(state.incomplete.value, false)
  state.chooseField(row(), 'count', undefined)
  await state.submit()
  assert.deepEqual(writes[0].binding.members[0].fields, { code: ['raw/value', 'code.1'] })
  await state.chooseSource('event', { type: 'device', id: 'new' })
  state.choose(row().member, row().options[0].item)
  assert.equal(row().fieldRows.length, 0)
  await state.submit()
  assert.equal('fields' in writes[1].binding.members[0], false)
})

test('nested source paths are shared by matching targets and editing does not rebuild candidates', async t => {
  const { state, props, row } = await fieldEditor(t)
  const { get } = props.request
  props.request = { ...props.request, get: async path => {
    const result = await get(path)
    const events = result.result.events
    if (events) events.push({ ...events[0], id: 'otherAlarm' })
    return result
  } }
  await new Promise(resolve => setImmediate(resolve))
  const [first, other] = state.groups.value[0].rows
  assert.equal(first.options[0].choice.source.memberId, 'alarm')
  assert.equal(first.options[0].choice, other.options[0].choice)
  const option = first.options[0].fields[0].options[0]
  assert.equal(other.options[0].fields[0].options[0], option)
  state.choose(first.member, first.options[0].item)
  state.chooseField(row(), 'code', option.value)
  assert.equal(row().options, first.options)
  assert.equal(row().fieldRows[0].selected, 'Result / Number')
  assert.equal(state.groups.value[0].rows[1].changed, false)
})

test('saved event fields reopen over the subject default without rereading either model on reselection', async t => {
  const { state, props, row, stored, writes } = await fieldEditor(t)
  const subject = { type: 'device', id: 'self', name: 'Self' }
  stored.objectType = subject.type
  stored.objectId = subject.id
  stored.members = stored.effectiveMembers = [{
    id: 'existing', memberId: 'alarm', relationId: 'observes', fields: { code: ['raw/value', 'code.1'] },
    source: { objectType: gateway.type, objectId: gateway.id, kind: 'deviceEvent', memberId: 'alarm', providerId: 'native' },
  }]
  const reads = []
  const { models } = props.request
  props.request = { ...props.request, models: async (type, id) => {
    reads.push(id)
    return models(type, id)
  } }
  props.target = { subject, source: subject }
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.groups.value[0].source.id, gateway.id)
  assert.equal(state.groups.value[0].source.relationId, 'observes')
  assert.equal(row().fieldRows[0].selected, 'Result / Number')
  assert.equal(state.changes.size, 0)
  await state.chooseSource('event', subject)
  assert.equal(row().chosen, undefined)
  state.choose(row().member, row().options[0].item)
  await state.submit()
  assert.deepEqual(reads, [subject.id, gateway.id])
  const [saved] = writes[0].binding.members
  assert.equal(saved.source.objectId, subject.id)
  assert.equal(saved.relationId, undefined)
  assert.equal(saved.fields, undefined)

  // A source hidden by permissions cannot replace the default or disclose any paths.
  reads.length = 0
  props.request = { ...props.request, objects: async () => [] }
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(reads, [subject.id])
  assert.equal(state.groups.value[0].source.id, subject.id)
  assert.equal(row().fieldRows.length, 0)
  assert.equal(row().current, 'components.ObjectModelMapping.connected')
})

test('a late saved source cannot override a selection or edit made on the default source', async t => {
  const { state, props, row, stored } = await fieldEditor(t)
  const subject = { type: 'device', id: 'self', name: 'Self' }
  stored.objectType = subject.type
  stored.objectId = subject.id
  stored.members = stored.effectiveMembers = [{
    id: 'existing', memberId: 'alarm', fields: { code: ['raw/value', 'code.1'] },
    source: { objectType: gateway.type, objectId: gateway.id, kind: 'event', memberId: 'alarm', providerId: 'native' },
  }]
  props.target = { subject, source: subject }
  for (const edit of [false, true]) {
    let finish
    props.request = { ...props.request, objects: () => new Promise(resolve => { finish = resolve }) }
    await new Promise(resolve => setImmediate(resolve))
    if (edit) state.choose(row().member, row().options[0].item)
    else await state.chooseSource('event', { type: 'device', id: 'manual' })
    finish([{ id: gateway.id, name: 'Saved' }])
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(state.groups.value[0].source.id, edit ? subject.id : 'manual')
    assert.equal(row().changed, edit)
  }
})

test('required flags on properties and value types both opt same-name events into field mapping', async t => {
  const { state, props, stored, writes } = await editor(t)
  const event = properties => ({ id: 'alarm', valueType: { type: 'object', properties } })
  const code = { id: 'code', valueType: { type: 'string' } }
  const expands = { required: true }
  const propertyRequired = { ...code, expands }
  const typeRequired = { ...code, valueType: { ...code.valueType, expands } }
  for (const [target, source, required] of [
    [propertyRequired, code, true],
    [typeRequired, code, true],
    [propertyRequired, typeRequired, true],
    [code, { ...code, expands: { required: false } }, false],
  ]) {
    props.request = { ...props.request,
      get: async path => ({ status: 200, result: path.endsWith('/_model') ? { events: [event([target])] } : stored }),
      models: async () => [{ providerId: 'native', metadata: { events: [event([source])] } }],
    }
    await new Promise(resolve => setImmediate(resolve))
    const row = state.groups.value[0].rows[0]
    assert.equal(row.single, false)
    state.choose(row.member, row.options[0].item)
    assert.equal(state.groups.value[0].rows[0].fieldRows[0].required, required)
    await state.submit()
    assert.deepEqual(writes.at(-1).binding.members[0].fields, { code: ['code'] })
  }
})

test('editing an event omits retired paths and keeps required fields blocking until reselected', async t => {
  const { state, row, stored, writes } = await fieldEditor(t)
  const mapping = { id: 'old', memberId: 'alarm', fields: { code: ['raw/value', 'code.1'], count: ['retired'] },
    source: { objectType: gateway.type, objectId: gateway.id, kind: 'event', memberId: 'alarm', providerId: 'native' } }
  stored.members = stored.effectiveMembers = [mapping]
  state.refresh.value++
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(row().fieldRows[1].selected, undefined)
  assert.equal(state.changes.size, 0)
  state.chooseField(row(), 'code', row().fieldRows[0].options[1].value)
  await state.submit()
  assert.deepEqual(writes[0].binding.members[0].fields, { code: ['raw/value', 'other'] })
  assert.deepEqual(mapping.fields.count, ['retired'])
  stored.members = stored.effectiveMembers = [{ ...mapping, fields: { code: ['retired'] } }]
  state.refresh.value++
  await new Promise(resolve => setImmediate(resolve))
  state.chooseField(row(), 'count', row().fieldRows[1].options[0].value)
  assert.equal(state.incomplete.value, true)
  await state.submit()
  assert.equal(writes.length, 1)
  state.chooseField(row(), 'code', row().fieldRows[0].options[0].value)
  assert.equal(state.incomplete.value, false)
})

test('field-only edits reopen and compare independently of the event identity', async t => {
  const { state, row, writes, stored, props, status } = await fieldEditor(t)
  const mapping = { id: 'existing', memberId: 'alarm', fields: { code: ['raw/value', 'code.1'] },
    source: { objectType: gateway.type, objectId: gateway.id, kind: 'event', memberId: 'alarm', providerId: 'native' } }
  stored.members = stored.effectiveMembers = [mapping]
  props.readonly = true
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(row().fieldRows[0].selected, 'Result / Number')
  const [first, second] = row().fieldRows[0].options
  state.chooseField(row(), 'code', second.value)
  assert.equal(state.changes.size, 0)
  props.readonly = false
  await new Promise(resolve => setImmediate(resolve))
  state.chooseField(row(), 'code', second.value)
  state.chooseField(row(), 'code', first.value)
  assert.equal(state.changes.size, 0)
  state.chooseField(row(), 'code', second.value)
  status(409)
  await state.submit()
  assert.equal(writes[0].binding.members[0].id, 'existing')
  assert.deepEqual(writes[0].binding.members[0].fields, { code: ['raw/value', 'other'] })
  stored.revision++
  stored.members = stored.effectiveMembers = [{ ...mapping, fields: { ...mapping.fields, count: ['count'] } }]
  await state.compare()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.conflicts.value.length, 1)
  assert.match(row().current, /Code ← Result \/ Reference/)
  assert.match(row().latestName, /Code ← Result \/ Number/)
  state.resolveConflict(false)
  assert.equal(row().fieldRows[1].selected, 'count')
  assert.equal(state.changes.size, 0)
})

test('legacy events reopen beside same-id readings and controls without sharing edits or reloading the model', async t => {
  const { state, stored, props, writes } = await editor(t)
  const event = { id: 'same', name: 'Alarm', valueType: { type: 'boolean' } }
  stored.members = stored.effectiveMembers = ['deviceProperty', 'deviceEvent', 'deviceFunction'].map(kind => ({
    id: kind, memberId: 'same', relationId: kind === 'deviceFunction' ? 'controls' : 'observes',
    source: { objectType: 'device', objectId: 'shared', providerId: 'native', kind, memberId: 'same' },
  }))
  const model = { ...(await props.request.get('/_model')).result, events: [event] }
  let loads = 0
  props.target = { subject: props.target.subject }
  props.request = { ...props.request,
    get: async path => ({ status: 200, result: path.endsWith('/_model') ? model : stored }),
    models: async () => {
      loads++
      return [{ providerId: 'native', metadata: model }]
    },
  }
  await new Promise(resolve => setImmediate(resolve))
  const rows = state.groups.value.map(group => group.rows[0])
  assert.equal(loads, 1)
  assert.deepEqual(rows.map(row => row.chosen?.label), ['Water', 'Alarm', 'Valve'])
  assert.equal(new Set(rows.map(row => row.key)).size, 3)
  state.choose(rows[1].member, rows[1].chosen.item)
  assert.equal(state.changes.size, 0)
  state.choose(rows[1].member)
  await state.submit()
  assert.deepEqual(writes[0].binding.members, [stored.members[0], stored.members[2]])

  stored.members[1].inactive = true
  stored.effectiveMembers = writes[0].binding.members
  props.readonly = true
  await new Promise(resolve => setImmediate(resolve))
  const row = state.groups.value[1].rows[0]
  assert.equal(row.chosen, undefined)
  assert.equal(row.current, 'components.ObjectModelMapping.inactive')
  state.choose(row.member)
  await state.submit()
  assert.equal(writes.length, 1)
})

test('an explicit monitoring source is shared once without selecting events or replacing drafts', async t => {
  const { state, stored, props, writes } = await editor(t)
  const enter = { id: 'enter', name: 'Entered', valueType: { type: 'boolean' } }
  const model = { ...(await props.request.get('/_model')).result, events: [enter, { ...enter, id: 'exit', name: 'Exited' }] }
  const loads = []
  props.target = { subject: props.target.subject }
  props.request = { ...props.request,
    get: async path => ({ status: 200, result: path.endsWith('/_model') ? model : stored }),
    models: async (_, id) => {
      loads.push(id)
      return [{ providerId: 'native', metadata: { ...model, events: [enter] } }]
    },
  }
  await new Promise(resolve => setImmediate(resolve))
  const monitor = { ...gateway, name: 'Monitor A', relationId: 'observes', mappingKinds: ['property', 'event'] }
  await state.chooseSource('property', monitor)
  const [readings, events, controls] = state.groups.value
  assert.deepEqual(loads, [gateway.id])
  assert.equal(events.source, monitor)
  assert.equal(controls.source, undefined)
  assert.deepEqual(events.rows.map(row => row.single), [true, false])
  assert.equal(state.changes.size, 0)
  for (const { rows: [row] } of [readings, events]) state.choose(row.member, row.options[0].item)
  await state.chooseSource('event', { ...monitor, id: 'other', name: 'Monitor B' })
  assert.equal(state.groups.value[0].source, monitor)
  const [row] = state.groups.value[1].rows
  assert.equal(row.chosen, undefined)
  assert.equal(row.current, 'Monitor A · Entered')
  state.choose(row.member, row.options[0].item)
  props.busy = true
  await state.submit()
  assert.equal(writes.length, 0)
  props.busy = false
  await state.submit()
  assert.deepEqual(writes[0].binding.members.map(({ source }) => [source.kind, source.objectId]),
    [['property', gateway.id], ['event', 'other']])
})

test('a conflicting revision resolves the new source name and keeps it when the draft is discarded', async t => {
  const { state, status, props, stored, writes } = await editor(t)
  const row = state.groups.value[0].rows[0]
  state.choose(row.member, row.options[0].item)
  status(409)
  await state.submit()
  const [choice] = writes[0].binding.members
  stored.revision++
  stored.members = stored.effectiveMembers = [{ ...choice, source: { ...choice.source, objectId: 'other' } }]
  const models = props.request.models
  props.request.models = () => models('device', gateway.id)
  await state.compare()
  await new Promise(resolve => setImmediate(resolve))
  const latest = 'Saved device · ' + row.options[0].label
  assert.equal(state.conflicts.value[0].latestName, latest)
  state.resolveConflict(false)
  assert.equal(state.groups.value[0].rows[0].current, latest)
  assert.equal(state.changes.size, 0)
  assert.equal(writes.length, 1)
})

test('different devices and same-name members share one revision and require review for changed controls', async t => {
  const { state, writes, saved } = await editor(t)
  const reading = state.groups.value[0].rows[0]
  assert.equal(reading.options.length, 2)
  assert.notEqual(reading.options[0].description, reading.options[1].description)
  state.choose(reading.member, reading.options[1].item)
  await state.chooseSource('action', { type: 'device', id: 'valve', name: 'Controller' })
  const command = state.groups.value[1].rows[0]
  assert.equal(command.single, false)
  state.choose(command.member, command.options[0].item)
  await state.submit()
  assert.equal(state.reviewing.value, true)
  assert.equal(writes.length, 0)
  await state.submit()
  assert.equal(saved(), 1)
  assert.deepEqual(writes.map(w => w.revision), [6])
  assert.deepEqual(writes[0].binding.members.map(({ source }) => [source.kind, source.objectId, source.memberId]),
    [['property', 'gateway', 'right'], ['action', 'valve', 'open']])
})

test('save failure and revision conflict preserve choices until explicit review or context change', async t => {
  const { state, status, writes, stored, props } = await editor(t)
  const row = state.groups.value[0].rows[0]
  state.choose(row.member, row.options[0].item)
  status(403)
  await state.submit()
  assert.equal(state.failure.value, 'saveFailed')
  assert.equal(state.changes.size, 1)
  status(409)
  await state.submit()
  await state.submit()
  assert.equal(writes.length, 2)
  stored.revision++
  stored.members = [{ ...writes[0].binding.members[0], source: { ...writes[0].binding.members[0].source, memberId: 'right' } }]
  stored.effectiveMembers = stored.members
  await state.compare()
  assert.equal(state.conflicts.value.length, 1)
  assert.ok(state.conflicts.value[0].latestName.endsWith(row.options[1].label))
  assert.ok(state.conflicts.value[0].current.endsWith(row.options[0].label))
  state.resolveConflict(true)
  status(200)
  await state.submit()
  assert.equal(writes[2].revision, 7)
  assert.equal(writes[2].binding.members[0].source.memberId, 'left')
  props.target = { subject: { type: 'facility', id: 'b' } }
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.changes.size, 0)
  assert.equal(state.data.value, undefined)
})

test('monitoring and control share reads within one edit while retaining separate relations', async t => {
  const { state, stored, props } = await editor(t)
  stored.members = stored.effectiveMembers = ['property', 'action'].map((kind, index) => ({
    id: 'm' + index, memberId: 'same', relationId: index ? 'controls' : 'observes',
    source: { objectType: 'device', objectId: 'shared', providerId: 'native', kind, memberId: index ? 'open' : 'left' },
  }))
  const raw = props.request
  const reads = []
  props.request = { ...raw,
    objects: async (type, ids) => { reads.push(['objects', type, ...ids]); return raw.objects(type, ids) },
    models: async (type, id) => { reads.push(['models', type, id]); return raw.models(type, id) },
  }
  props.target = { subject: props.target.subject }
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(reads, [['objects', 'device', 'shared'], ['models', 'device', 'shared']])
  assert.deepEqual(state.groups.value.map(g => [g.kind, g.source?.relationId]), [['property', 'observes'], ['action', 'controls']])
  assert.equal(state.changes.size, 0)
  props.target = { ...props.target }
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(reads.slice(2), reads.slice(0, 2))
})

test('reopening a mixed setup shows the saved source and operation without changing the draft', async t => {
  const { state, stored, props, writes } = await editor(t)
  stored.members = [{ id: 'command', memberId: 'same', source: {
    objectType: 'device', objectId: 'valve', memberId: 'open', providerId: 'native', kind: 'deviceFunction',
  } }]
  stored.effectiveMembers = stored.members
  props.target = { subject: props.target.subject }
  await new Promise(resolve => setImmediate(resolve))
  const controls = state.groups.value[1]
  assert.equal(controls.source.name, 'Saved device')
  assert.equal(controls.rows[0].chosen.label, 'Valve')
  assert.equal(state.changes.size, 0)
  state.choose(controls.rows[0].member, controls.rows[0].chosen.item)
  assert.equal(state.changes.size, 0)
  assert.deepEqual(writes, [])
})

test('mixed sources show authorized names per row without picking a device or loading its model', async t => {
  const { state, stored, props } = await editor(t)
  const { get } = props.request
  const queries = []
  props.request = { ...props.request,
    get: async path => {
      const data = await get(path)
      if (path.endsWith('/_model')) data.result.properties.push({ ...data.result.properties[0], id: 'rate' })
      return data
    },
    objects: async (type, ids) => {
      queries.push([type, ids])
      return [{ id: 'a', name: 'Meter A' }]
    },
    models: async () => { queries.push('models'); return [] },
  }
  stored.members = ['same', 'rate'].map((memberId, index) => ({ id: memberId, memberId, relationId: 'observes',
    source: { kind: 'property', objectType: 'device', objectId: index ? 'b' : 'a', providerId: 'native', memberId: 'left' },
  }))
  stored.effectiveMembers = stored.members
  props.target = { subject: props.target.subject }
  await new Promise(resolve => setImmediate(resolve))
  const readings = state.groups.value[0]
  assert.deepEqual(queries, [['device', ['a', 'b']]])
  assert.equal(readings.source, undefined)
  assert.deepEqual(readings.rows.map(row => row.current), ['Meter A · left', 'components.ObjectModelMapping.connected'])
  assert.equal(state.changes.size, 0)
})

test('mixed event sources retain the actual members on reopen and during conflict review', async t => {
  const { state, props, stored, status, writes } = await editor(t)
  const events = ['identified', 'entered', 'exited'].map(id => ({ id, valueType: { type: 'boolean' } }))
  const link = (memberId, objectId, original, providerId = 'native') => ({
    id: memberId, memberId, relationId: 'observes',
    source: { objectType: 'device', objectId, providerId, kind: 'event', memberId: original },
  })
  stored.members = stored.effectiveMembers = [
    link('identified', 'a', 'tag'), link('entered', 'b', 'out'), link('exited', 'b', 'in'),
  ]
  const requests = []
  props.target = { subject: props.target.subject }
  props.readonly = true
  props.request = { ...props.request,
    get: async path => ({ status: 200, result: path.endsWith('/_model') ? { events } : { ...stored } }),
    objects: async (_, ids) => {
      requests.push(ids)
      return [{ id: 'a', name: 'Reader' }, { id: 'b', name: 'Sensor' }]
    },
    models: async (_, id) => {
      requests.push(id)
      return [{ providerId: 'native', metadata: { events } }]
    },
  }
  await new Promise(resolve => setImmediate(resolve))
  const group = () => state.groups.value[0]
  assert.deepEqual(group().rows.map(row => row.current), ['Reader · tag', 'Sensor · out', 'Sensor · in'])
  assert.deepEqual(requests, [['a', 'b']])
  assert.equal(group().source, undefined)

  props.readonly = false
  await new Promise(resolve => setImmediate(resolve))
  await state.chooseSource('event', { type: 'device', id: 'a', name: 'Reader', relationId: 'observes' })
  const row = group().rows[1]
  state.choose(row.member, row.options[1].item)
  status(409)
  await state.submit()
  stored.revision++
  stored.members = stored.effectiveMembers = stored.members.map(item =>
    item.memberId === 'entered' ? link('entered', 'b', 'in', 'external') : item)
  await state.compare()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.conflicts.value[0].latestName, 'Sensor · external · in')
  state.resolveConflict(false)
  assert.deepEqual(group().rows.slice(1).map(row => row.current), ['Sensor · external · in', 'Sensor · native · in'])
  assert.deepEqual(requests.filter(item => typeof item === 'string'), ['a'])
  assert.equal(writes.length, 1)
})

test('a pending choice belongs to its relation even when another relation uses the same object and member', async t => {
  const { state, writes } = await editor(t)
  const first = { ...gateway, relationId: 'first', mappingKinds: ['property'] }
  const second = { ...first, relationId: 'second' }
  const reading = () => state.groups.value[0].rows[0]
  await state.chooseSource('property', first)
  state.choose(reading().member, reading().options[0].item)
  await state.chooseSource('property', second)
  assert.equal(reading().chosen, undefined)
  await state.chooseSource('property', first)
  assert.equal(reading().chosen.item.ref.id, 'left')
  await state.submit()
  assert.equal(writes[0].binding.members[0].relationId, 'first')
})

test('a legacy kind and a missing optional relation do not create a conflict, but unlinking does', async t => {
  const { state, stored, props } = await editor(t)
  const source = { objectType: gateway.type, objectId: gateway.id, providerId: 'native', memberId: 'left' }
  const direct = { id: 'volume', memberId: 'same', source: { ...source, kind: 'deviceProperty' } }
  stored.members = stored.effectiveMembers = [direct]
  props.target = { ...props.target }
  await new Promise(resolve => setImmediate(resolve))
  const reading = state.groups.value[0].rows[0]
  state.choose(reading.member, reading.options[1].item)
  stored.members = stored.effectiveMembers = [{ ...direct, relationId: null, source: { ...source, kind: 'property' } }]
  await state.compare()
  assert.equal(state.conflicts.value.length, 0)
  state.resolveConflict(true)
  stored.members = [{ ...direct, inactive: true }]
  stored.effectiveMembers = []
  await state.compare()
  assert.equal(state.conflicts.value[0].latestName, 'components.ObjectModelMapping.inactive')
})

test('a view-only editor cannot change devices, edit or submit', async t => {
  const { state, props, writes } = await editor(t)
  props.readonly = true
  await new Promise(resolve => setImmediate(resolve))
  const reading = state.groups.value[0].rows[0]
  state.choose(reading.member, reading.options[0].item)
  await state.chooseSource('action', { type: 'device', id: 'other' })
  assert.equal(state.groups.value[1].source.id, gateway.id)
  assert.equal(state.changes.size, 0)
  await state.submit()
  assert.deepEqual(writes, [])
})

test('one device can supply readings and actions through distinct declared relations', async t => {
  const { state, props, stored, writes } = await editor(t)
  const models = props.request.models
  props.request = { ...props.request, models: async (...args) => {
    const data = await models(...args)
    data[0].metadata.functions = (await models('device', 'valve'))[0].metadata.functions
    return data
  } }
  const monitor = { ...gateway, relationId: 'observes', mappingKinds: ['property'] }
  const controller = { ...gateway, relationId: 'controls', mappingKinds: ['action'] }
  props.target = { ...props.target, source: monitor }
  await new Promise(resolve => setImmediate(resolve))
  const reading = state.groups.value[0].rows[0]
  state.choose(reading.member, reading.options[0].item)
  await state.chooseSource('action', monitor)
  assert.equal(state.groups.value[1].rows[0].options.length, 0)
  await state.chooseSource('action', controller)
  const command = state.groups.value[1].rows[0]
  state.choose(command.member, command.options[0].item)
  await state.submit()
  await state.submit()
  assert.deepEqual(writes[0].binding.members.map(item => item.relationId), ['observes', 'controls'])

  stored.members = writes[0].binding.members.map(item => ({ ...item, inactive: true }))
  props.target = { subject: props.target.subject }
  await new Promise(resolve => setImmediate(resolve))
  for (const { rows: [row] } of state.groups.value) {
    assert.equal(row.active, undefined)
    assert.equal(row.changed, false)
    assert.ok(row.current)
  }
})
