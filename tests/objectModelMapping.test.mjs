import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { effectScope, shallowReactive } from 'vue'
import { resolve } from 'node:path'

const result = await build({
  stdin: { resolveDir: resolve(import.meta.dirname, '../src/object-capability'),
    contents: "export * from './modelMapping'; export * from './useObjectModelMapping'; export * from './useSourceMapping'; export * from './sourceMapping'" },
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

const { mappingDraft, mappedMember, matchesMember, sameMapping, saveMapping, readMapping, useObjectModelMapping, useSourceMapping,
  templateChoices, templateTargets, compatible, linksFor, inheritedRows, versionKey, fixedInputFields, completeFixedInputs } = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
const gateway = { type: 'device', id: 'gateway' }
const reading = { ref: { kind: 'property', id: 'volume' } }
const sensor = { ref: { kind: 'property', id: 'channel.3', type: 'device', providerId: 'native' } }
const action = { id: 'command', memberId: 'volume', source: { kind: 'deviceFunction' } }
const old = { id: 'original', memberId: 'volume', source: { kind: 'deviceProperty' } }
const binding = { members: [old, action], effectiveMembers: [old, action], modelRevision: 3, revision: 6,
  productBindingId: 'product', productRevision: 4, customFields: { note: 'keep' } }

test('changing a field on the same device keeps its relation dependency, replacing it uses the new purpose', () => {
  const picked = { ...gateway, relationId: 'observes', mappingOnly: true }
  const change = (row, source) => mappingDraft({ ...binding, members: [row] }, reading, source, sensor).members[0]
  const linked = { ...old, relationId: 'observes', source: { ...old.source, objectType: 'device', objectId: gateway.id } }
  assert.equal(change(linked, picked).mappingOnly, undefined)
  assert.equal(change({ ...linked, mappingOnly: false }, picked).mappingOnly, false)
  assert.equal(change({ ...linked, mappingOnly: true }, { ...gateway, relationId: 'observes' }).mappingOnly, true)
  const replaced = change(linked, { ...picked, id: 'another' })
  assert.equal(replaced.relationId, 'observes')
  assert.equal(replaced.mappingOnly, true)
  const self = change(replaced, { type: 'device', id: 'self' })
  assert.equal(self.relationId, undefined)
  assert.equal(self.mappingOnly, undefined)
})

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
    { sourceLinks: linksFor(gateway, waterTemplate, sourceRelations) },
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

const waterSource = (id, unit) => ({
  id, name: id, valueType: { type: 'double', unit },
  expands: { templateMemberSource: { objectType: 'device', providerId: 'device-data', kind: 'property', memberId: id } },
})
const meterProduct = {
  properties: [waterSource('instantaneous_traffic', 'm³/h'), waterSource('instantaneous_flow_rate', 'm/s'),
    waterSource('positive_cumulative_traffic', 'm³'), waterSource('difference', 'm³')],
  functions: [{ id: 'openDoor', inputs: [], expands: { templateMemberSource: {
    objectType: 'device', providerId: 'device-native', kind: 'action', memberId: 'openDoor',
  } } }],
}
const model = { properties: [
  { id: 'flowRate', valueType: { type: 'double', unit: 'm³/h' } },
  { id: 'totalVolume', valueType: { type: 'double', unit: 'm³' } },
] }
const waterType = 'space-facility-water-meter'
const product = { type: 'product', id: 'meter' }
const sourceRelations = [{ relationId: 'observes', mappingKinds: ['property', 'event'] }, { relationId: 'controls', mappingKinds: ['action'] }]
const ok = result => ({ status: 200, result })

async function openSources(t, template, saved, templates = [], configure) {
  const scope = effectScope()
  t.after(() => scope.stop())
  const posts = [], writes = []
  const subject = template ? product : { type: 'facility', id: 'F1' }
  const initial = saved ?? (template ? undefined : {
    objectType: subject.type, objectId: subject.id, businessTypeId: waterType,
    revision: 1, modelRevision: 4, members: [], enabled: true,
  })
  const props = shallowReactive({ template, subject, modelRevision: 4, model, businessTypeId: waterType, relations: sourceRelations,
    request: {
      get: async path => {
        if (path.endsWith('/values/_model')) return ok(model)
        if (path.endsWith('/_templates')) return ok(path.includes('/C/') ? [] : templates)
        if (path.includes('/revisions/')) return ok(saved?.preset)
        return ok(initial)
      },
      models: async type => [{ providerId: type === 'product' ? 'product' : 'device-data', name: 'model', metadata:
        type === 'product' ? meterProduct : { properties: meterProduct.properties.map(entry => ({
          ...entry, expands: { objectSampleAccess: true },
        })) },
      }],
      objects: async (type, ids) => ids.map(id => ({ type, id, name: id })),
      post: async (path, draft) => { posts.push(path); return ok(draft) },
      put: async (path, body) => { writes.push(body); return ok({ ...body.binding, id: template ? 'T' : 'F', revision: body.revision + 1 }) },
    },
  })
  configure?.(props)
  const state = scope.run(() => useSourceMapping(props))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.error.value, '')
  return { state, writes, posts, props }
}

test('template setup uses the declared instance providers and leaves concrete sources empty', async t => {
  const { state, writes, posts } = await openSources(t, true)
  const [flow, total] = state.rows.value
  assert.deepEqual(flow.options.map(item => item.entry.ref.id), ['instantaneous_traffic'])
  assert.deepEqual(total.options.map(item => item.entry.ref.id), ['positive_cumulative_traffic', 'difference'])
  state.change(flow, flow.options[0].value)
  state.change(total, total.options[0].value)
  const saved = await state.submit()
  assert.equal(saved.templateOnly, true)
  assert.deepEqual(saved.members, [])
  assert.deepEqual(saved.productMappings[0].source, meterProduct.properties[0].expands.templateMemberSource)
  assert.equal(writes[0].bindSources, false)
  assert.deepEqual(posts, [])
  assert.equal(writes.length, 1)
  assert.equal(state.dirty.value, false)
  const declared = templateChoices([{ name: 'product', providerId: 'product', metadata: meterProduct }])
  assert.equal(declared.at(-1).ref.kind, 'action')
  const links = linksFor({ type: 'device', id: 'A' }, {
    ...saved, productMappings: [...saved.productMappings, { memberId: 'openDoor', source: meterProduct.functions[0].expands.templateMemberSource }],
  }, sourceRelations)
  assert.deepEqual(links.map(item => item.relationId), ['observes', 'controls'])
})

const waterTemplate = { id: 'T', objectId: 'meter', enabled: true, businessTypeId: waterType, modelRevision: 4, revision: 1,
  productMappings: [{ id: 'r', memberId: 'totalVolume', source: meterProduct.properties[2].expands.templateMemberSource }] }
const deviceA = { type: 'device', id: 'A' }

function eventSources(props) {
  const event = (id, properties) => ({ id, valueType: { type: 'object', properties } })
  const code = { id: 'code', expands: { required: true }, valueType: { type: 'string' } }
  const count = { id: 'count', valueType: { type: 'long' } }
  const target = event('alarm', [code, count])
  const events = [
    event('reordered', [count, code]),
    event('nested', [count, { id: 'raw/data', valueType: { type: 'object', properties: [{ ...code, id: 'code.1' }] } }]),
    event('missing', [count]),
    event('direct', [code, count]),
  ]
  const { get } = props.request
  props.model = { events: [target] }
  props.request.get = path => path.endsWith('/values/_model') ? ok(props.model) : get(path)
  props.request.models = async () => [{ providerId: 'native', metadata: { events: events.map(item => ({
    ...item, expands: { templateMemberSource: { objectType: 'device', providerId: 'native', memberId: item.id, kind: 'event' } },
  })) } }]
}

test('instance events reuse field mapping and never carry an incompatible product preset', async t => {
  const preset = { ...waterTemplate, productMappings: [{ id: 'alarm', memberId: 'alarm',
    source: { objectType: 'device', providerId: 'native', memberId: 'reordered', kind: 'event' } }] }
  const product = await openSources(t, true, undefined, [], eventSources)
  assert.deepEqual(product.state.rows.value[0].options.map(item => item.entry.ref.id), ['direct'])
  const { state, writes } = await openSources(t, false, undefined, [preset], eventSources)
  const row = () => state.rows.value[0]
  assert.equal(await state.pick(row().key, deviceA), 'choose')
  assert.equal(state.dirty.value, false)
  assert.deepEqual(row().options.map(item => item.entry.ref.id), ['reordered', 'nested', 'direct'])
  state.apply(deviceA, 'observes', preset)
  assert.equal(state.canSave.value, false)
  state.undo()
  const [reordered, nested, direct] = row().options
  state.change(row(), reordered.value)
  assert.deepEqual(row().fieldRows.map(field => field.path), [['code'], ['count']])
  assert.equal(state.canSave.value, true)
  state.change(row(), nested.value)
  assert.equal(row().missingFields, true)
  await state.submit()
  assert.equal(writes.length, 0)
  state.chooseField(row(), 'code', row().fieldRows[0].options[0].value)
  state.chooseField(row(), 'count', undefined)
  await state.submit()
  assert.deepEqual(writes[0].binding.sourceLinks, [])
  assert.deepEqual(writes[0].binding.members[0].fields, { code: ['raw/data', 'code.1'] })
  state.change(row(), nested.value)
  assert.equal(state.dirty.value, false)
  state.change(row(), direct.value)
  assert.deepEqual(row().fieldRows, [])
  state.undo()
  assert.deepEqual(row().fieldRows[0].path, ['raw/data', 'code.1'])
  state.change(row(), direct.value)
  await state.submit()
  assert.equal('fields' in writes[1].binding.members[0], false)
})

test('editing a saved projected event keeps the original member identity and relation policy', async t => {
  const original = { id: 'saved', memberId: 'alarm', fields: { code: ['raw/data', 'code.1'] }, relationId: 'observes',
    source: { objectType: 'device', objectId: 'A', kind: 'deviceEvent', memberId: 'nested', providerId: 'native' } }
  const saved = { objectType: 'facility', objectId: 'F1', businessTypeId: waterType,
    revision: 1, modelRevision: 4, enabled: true, members: [original] }
  const { state, writes } = await openSources(t, false, saved, [], eventSources)
  const row = () => state.rows.value[0]
  assert.deepEqual(row().fieldRows[0].path, ['raw/data', 'code.1'])
  assert.equal(state.dirty.value, false)
  state.chooseField(row(), 'count', row().fieldRows[1].options[0].value)
  await state.submit()
  const [member] = writes[0].binding.members
  assert.equal(member.id, original.id)
  assert.equal(member.mappingOnly, undefined)
  assert.deepEqual(member.fields, { ...original.fields, count: ['count'] })
})

test('template choices require a matching metadata group and an instance action or a legacy action declaration', () => {
  const item = (id, kind, expands = {}) => ({ id, expands: { ...expands,
    templateMemberSource: { objectType: 'device', providerId: 'native', memberId: id, kind },
  } })
  const choices = templateChoices([{ metadata: {
    properties: [item('level', 'property'), item('notAction', 'action')],
    functions: [item('legacy', 'deviceFunction'), item('run', 'action', { functionKind: 'action' }),
      item('query', 'action', { functionKind: 'query' }), item('create', 'action', { functionKind: 'action', objectCreate: {} }),
      item('legacyCreate', 'action', { objectCreate: {} }), item('notEvent', 'event')],
    events: [item('alarm', 'event'), item('notProperty', 'property')],
  } }])
  assert.deepEqual(choices.map(item => [item.ref.id, item.ref.kind]), [
    ['level', 'property'], ['legacy', 'action'], ['run', 'action'], ['alarm', 'event'],
  ])
})

test('an existing product preset opens and saves its applied model without taking the current directory revision', async t => {
  const saved = { ...waterTemplate, objectType: 'product', templateOnly: true, members: [], modelRevision: 3, revision: 9 }
  const queries = []
  const { state, writes, props } = await openSources(t, true, saved, [], props => {
    props.model = undefined
    const read = props.request.get
    props.request.get = (path, params, config) => {
      if (!path.endsWith('/values/_model')) return read(path)
      queries.push([path, params, config.signal.aborted])
      return ok({ properties: [model.properties[1]] })
    }
  })
  assert.deepEqual(queries, [['/relation/type-bindings/product/meter/' + waterType + '/values/_model', { modelRevision: 3 }, false]])
  assert.equal(state.rows.value.length, 1)
  const [row] = state.rows.value
  assert.equal(row.chosen.entry.ref.id, 'positive_cumulative_traffic')
  state.change(row, row.options[1].value)
  await state.submit()
  assert.equal(writes[0].revision, 9)
  assert.equal(writes[0].binding.modelRevision, 3)
  assert.equal(writes[0].binding.productMappings[0].source.memberId, 'difference')
  props.request.get = async path => path.endsWith('/values/_model') ? { status: 403 } : ok(saved)
  state.refresh.value++
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.error.value, 'readError')
  assert.equal(state.rows.value.length, 0)
  await state.submit()
  assert.equal(writes.length, 1)
})

test('legacy source kinds select the same relations on inheritance and pinned template readback', () => {
  const row = (kind, objectType = 'device') => ({ id: kind, memberId: kind, source: { objectType, kind, memberId: kind } })
  const preset = { ...waterTemplate, productMappings: [
    row('deviceProperty'), row('deviceEvent'), row('deviceFunction'), row('metricOutput'), row('unknown'), row('property', 'other'),
  ] }
  const links = linksFor(deviceA, preset, sourceRelations)
  assert.deepEqual(links.map(item => item.relationId), ['observes', 'controls'])
  const presets = new Map([[versionKey(preset.id, preset.revision), preset]])
  const rows = inheritedRows(links, presets, sourceRelations)
  assert.deepEqual(rows.map(item => [item.relationId, item.source.kind]), [
    ['observes', 'deviceProperty'], ['observes', 'deviceEvent'], ['observes', 'metricOutput'], ['controls', 'deviceFunction'],
  ])
  assert.deepEqual(inheritedRows(links, presets, []), [])
})

test('an inherited preset stores only the source link; a manual source is an explicit override', async t => {
  const { state, writes, posts } = await openSources(t, false, undefined, [waterTemplate])
  await state.add(deviceA)
  assert.equal(state.rows.value[1].inherited, true)
  assert.equal(posts.length + writes.length, 0)
  await state.submit()
  assert.deepEqual(writes[0].binding.members, [])
  assert.equal(writes[0].bindSources, false)
  assert.deepEqual(writes[0].binding.sourceLinks, [{ objectType: 'device', objectId: 'A', relationId: 'observes', mappingOnly: true, templateBindingId: 'T', templateRevision: 1 }])
  assert.equal('effectiveMembers' in writes[0].binding, false)
  await state.add({ type: 'device', id: 'C' })
  let total = state.rows.value[1]
  state.change(total, total.options.find(item => item.source.id === 'C' && item.entry.ref.id === 'difference').value)
  assert.equal(state.rows.value[1].restore, true)
  await state.submit()
  assert.equal(writes[1].binding.members[0].source.objectId, 'C')
  assert.equal(writes[1].binding.members[0].mappingOnly, true)
  assert.equal(writes[1].binding.sourceLinks[0].mappingOnly, true)
  assert.equal(writes[1].bindSources, false)
  assert.equal(writes[1].binding.sourceLinks.length, 1)
  state.change(state.rows.value[1])
  assert.equal(state.rows.value[1].chosen.source.id, 'A')
  state.apply(deviceA, 'observes')
  await state.submit()
  assert.deepEqual(writes[2].binding.sourceLinks, [])
  assert.deepEqual(writes[2].binding.members, [])
})

test('a preset preserves explicit choices and previews the actual restore source and unit', async t => {
  const preset = { ...waterTemplate, productMappings: [
    ...waterTemplate.productMappings,
    { id: 'instant', memberId: 'flowRate', source: meterProduct.properties[0].expands.templateMemberSource },
  ] }
  const { state } = await openSources(t, false, undefined, [preset])
  state.focused.value = state.rows.value[0].key
  await state.add(deviceA)
  const [flow, total] = state.rows.value
  state.change(flow, flow.options[0].value)
  state.change(total, total.options.find(option => option.entry.ref.id === 'difference').value)
  state.apply(deviceA, 'observes', preset)
  const retained = () => state.presetsFor(state.rows.value[0], state.sources.value[0].key)[0].retained
  assert.equal(retained(), 2)
  assert.equal(state.rows.value[1].chosen.entry.ref.id, 'difference')
  assert.equal(state.rows.value[1].restoreLabel, 'A / positive_cumulative_traffic')
  assert.equal(state.rows.value[1].restoreUnit, 'm³')
  state.change(state.rows.value[0])
  assert.equal(retained(), 1)
  state.change(state.rows.value[1])
  assert.equal(retained(), 0)
  assert.ok(state.rows.value.every(row => row.inherited))
})

test('all facility targets remain editable after an incompatible device or a missing source', async t => {
  const { state } = await openSources(t, false, {
    objectType: 'facility', objectId: 'F1', enabled: true, businessTypeId: waterType, members: [], revision: 2,
    sourceLinks: linksFor(deviceA, waterTemplate, sourceRelations), modelRevision: 4,
  }, [waterTemplate], props => {
    props.request.models = async () => [{ providerId: 'device-data', metadata: { properties: [] } }]
  })
  assert.equal(state.groups.value.primary.length, 2)
  assert.deepEqual(state.groups.value.other, [])
  assert.equal(state.groups.value.primary[1].missing, true)
  assert.equal(await state.pick(state.rows.value[0].key, deviceA), 'empty')
  const other = { type: 'device', id: 'B' }
  await state.add(other)
  state.apply(other, 'observes', waterTemplate)
  assert.equal(state.groups.value.primary[1].conflict, true)
  assert.equal(state.groups.value.primary[1].presetKeys.length, 2)
  assert.equal(state.canSave.value, false)
})

const bothReadings = { ...waterTemplate, productMappings: [
  { id: 'instant', memberId: 'flowRate', source: meterProduct.properties[0].expands.templateMemberSource },
  ...waterTemplate.productMappings,
] }
const deviceC = { type: 'device', id: 'C' }

const mixedPreset = { ...bothReadings, productMappings: [...bothReadings.productMappings,
  { id: 'action', memberId: 'open', source: meterProduct.functions[0].expands.templateMemberSource }] }
function withControl(props) {
  const action = { id: 'open', inputs: [], expands: { functionKind: 'action' } }
  const get = props.request.get, models = props.request.models
  props.request.get = path => path.endsWith('/values/_model') ? ok({ ...model, functions: [action] }) : get(path)
  props.request.models = async type => [...await models(type), {
    providerId: 'device-native', metadata: { functions: [{ ...action, id: 'openDoor' }] },
  }]
}

const channel = { id: 'channel', valueType: { type: 'int' } }
const delay = { id: 'delay', valueType: { type: 'int' } }
const relay = { id: 'relay', memberId: 'open', source: meterProduct.functions[0].expands.templateMemberSource }
function withChannel(props) {
  const target = { id: 'open', inputs: [delay], expands: { functionKind: 'action' } }
  const concrete = { ...target, id: 'openDoor', inputs: [channel, delay] }
  const get = props.request.get, models = props.request.models
  props.model = { ...model, functions: [target] }
  props.request.get = path => path.endsWith('/values/_model') ? ok(props.model) : get(path)
  props.providers = [{ providerId: 'product', metadata: { ...meterProduct, functions: [
    { ...concrete, expands: { templateMemberSource: relay.source } },
  ] } }]
  props.request.models = async type => [...await models(type), {
    providerId: 'device-native', metadata: { functions: [concrete, { ...target, id: 'direct' }] },
  }]
}

test('only extra action inputs can be fixed, leaving the original input contract intact', () => {
  const command = (...inputs) => ({ ref: { kind: 'action' }, metadata: { inputs } })
  const mode = { id: 'mode', valueType: { type: 'boolean' } }
  const tags = { id: 'tags', valueType: { type: 'array', elementType: { type: 'string' } } }
  const target = command(delay, mode)
  const source = command(channel, delay, tags, mode)
  assert.equal(matchesMember(target, source), false)
  assert.equal(compatible(target, source), true)
  assert.deepEqual(fixedInputFields(target, source), [channel, tags])
  assert.equal(compatible(target, target), true)
  assert.deepEqual(fixedInputFields(target, target), [])
  for (const invalid of [command(mode, delay), command(channel, mode), command(mode, mode, delay),
    command({ ...delay, valueType: { type: 'double' } }, mode), command(channel, channel, delay, mode)]) {
    assert.equal(compatible(target, invalid), false)
  }
  for (const valueType of [{ type: 'object' }, { type: 'password' }, { type: 'enum', elements: [] },
    { type: 'enum', multi: true, elements: [{ value: 'a' }] }, { type: 'array', elementType: tags.valueType }]) {
    assert.equal(compatible(target, command(delay, { id: 'config', valueType }, mode)), false)
  }
  const fields = [channel, mode, tags]
  const valid = { channel: 0, mode: false, tags: ['a'] }
  assert.equal(completeFixedInputs(fields, valid), true)
  for (const values of [{ ...valid, channel: null }, { ...valid, delay: 1 }, { ...valid, tags: [] },
    { ...valid, tags: ['  '] }, { channel: 0, delay: 1, tags: ['a'] }]) assert.equal(completeFixedInputs(fields, values), false)
})

test('template fixed inputs require an explicit value and are inherited without copying to the instance', async t => {
  const { state, writes } = await openSources(t, true, undefined, [], withChannel)
  const row = state.rows.value[2]
  const value = row.options[0].value
  for (const input of [undefined, {}, { channel: null }, { channel: 1, delay: 3 }, { delay: 1 }]) {
    state.change(row, value, input)
    assert.equal(state.dirty.value, false)
  }
  state.change(row, value, { channel: 0 })
  const saved = await state.submit()
  const id = writes[0].binding.productMappings[0].id
  assert.ok(id)
  assert.deepEqual(writes[0].binding.productMappings[0], { ...relay, id, fixedInputs: { channel: 0 } })
  assert.deepEqual(state.rows.value[2].fixedInputs, { channel: 0 })
  state.change(state.rows.value[2], value, { channel: 3 })
  await state.submit()
  assert.deepEqual(writes[1].binding.productMappings[0], { ...relay, id, fixedInputs: { channel: 3 } })
  const instance = await openSources(t, false, undefined, [saved], withChannel)
  const editor = instance.state
  assert.equal(await editor.pick(editor.rows.value[2].key, deviceA), 'applied')
  assert.deepEqual(editor.rows.value[2].fixedInputs, { channel: 0 })
  assert.equal(editor.rows.value[2].changedControl, true)
  await editor.submit()
  assert.deepEqual(instance.writes[0].binding.members, [])
  assert.equal(instance.writes[0].binding.sourceLinks[0].relationId, 'controls')
  assert.equal('fixedInputs' in instance.writes[0].binding.sourceLinks[0], false)
})

test('changing only a fixed input requires review, undo and restore retain the original preset', async t => {
  const preset = { ...waterTemplate, productMappings: [{ ...relay, fixedInputs: { channel: 2 } }] }
  const control = { ...preset.productMappings[0], relationId: 'controls', source: { ...relay.source, objectId: 'A' } }
  const reading = { ...waterTemplate.productMappings[0], relationId: 'observes', mappingOnly: true,
    source: { ...waterTemplate.productMappings[0].source, objectId: 'A' } }
  const { state, writes } = await openSources(t, false, {
    objectType: 'facility', objectId: 'F1', businessTypeId: waterType, enabled: true, modelRevision: 4, revision: 7,
    sourceLinks: linksFor(deviceA, preset, sourceRelations), members: [reading], effectiveMembers: [reading, control],
  }, [preset], withChannel)
  const row = () => state.rows.value[2]
  const edit = channel => state.change(row(), row().chosen.value, { channel })
  assert.equal(row().changedControl, false)
  edit(3)
  assert.equal(row().inherited, false)
  assert.equal(row().changedControl, true)
  assert.equal(row().restore, true)
  state.undo()
  assert.equal(state.dirty.value, false)
  assert.deepEqual(row().fixedInputs, { channel: 2 })
  edit(3)
  edit(2)
  assert.equal(row().inherited, true)
  assert.equal(row().changedControl, false)
  edit(3)
  await state.submit()
  assert.deepEqual(writes[0].binding.members[0], reading)
  assert.deepEqual(writes[0].binding.members[1].fixedInputs, { channel: 3 })
  assert.equal('mappingOnly' in writes[0].binding.members[1], false)
  edit(3)
  assert.equal(state.dirty.value, false)
  state.change(row())
  assert.deepEqual(row().fixedInputs, { channel: 2 })
  assert.equal(row().changedControl, true)
  await state.submit()
  assert.deepEqual(writes[1].binding.members, [reading])
  assert.deepEqual(preset.productMappings[0].fixedInputs, { channel: 2 })
})

test('an existing usage keeps its original dependence on relations until the user chooses a new source', async t => {
  const links = linksFor(deviceA, waterTemplate, sourceRelations)
  const control = { ...relay, relationId: 'controls', source: { ...relay.source, objectId: 'A' },
    fixedInputs: { channel: 1 }, mappingOnly: false }
  const { state, writes } = await openSources(t, false, {
    objectType: 'facility', objectId: 'F1', businessTypeId: waterType, enabled: true, modelRevision: 4, revision: 7,
    sourceLinks: links, members: [control], effectiveMembers: [],
  }, [waterTemplate], withChannel)
  const flow = state.rows.value[0]
  state.change(flow, flow.options[0].value)
  await state.submit()
  assert.equal(writes[0].bindSources, false)
  assert.deepEqual(writes[0].binding.sourceLinks, links)
  assert.deepEqual(writes[0].binding.members[0], control)
  assert.equal(writes[0].binding.members[1].mappingOnly, true)
  const action = () => state.rows.value[2]
  state.change(action(), action().chosen.value, { channel: 3 })
  await state.submit()
  assert.equal(writes[1].binding.members[0].mappingOnly, false)
  await state.pick(action().key, deviceC)
  const alternate = action().options.find(item => item.source.id === deviceC.id && item.entry.ref.id === 'openDoor')
  state.change(action(), alternate.value, { channel: 4 })
  await state.submit()
  assert.equal(writes[2].binding.members[0].mappingOnly, true)
  assert.equal(writes[2].binding.members[0].source.objectId, deviceC.id)
  assert.deepEqual(writes[2].binding.sourceLinks, links)
})

test('known actions without fixed inputs must be completed or removed, including explicitly applied presets', async t => {
  const legacy = { ...waterTemplate, objectType: 'product', templateOnly: true, members: [],
    productMappings: [...waterTemplate.productMappings, relay] }
  const { state, writes } = await openSources(t, true, legacy, [], withChannel)
  const flow = state.rows.value[0]
  state.change(flow, flow.options[0].value)
  const old = state.rows.value[2]
  assert.equal(old.missingInputs, true)
  assert.equal(state.canSave.value, false)
  await state.submit()
  assert.equal(writes.length, 0)
  state.change(old, old.chosen.value, { channel: 0 })
  assert.equal(state.rows.value[2].missingInputs, false)
  await state.submit()
  assert.deepEqual(writes[0].binding.productMappings[1], { ...relay, fixedInputs: { channel: 0 } })
  assert.equal(state.rows.value[2].remove, true)
  state.change(state.rows.value[2])
  await state.submit()
  assert.ok(writes[1].binding.productMappings.every(item => item.id !== relay.id))
  const instance = await openSources(t, false, undefined, [legacy], withChannel)
  const editor = instance.state
  assert.equal(await editor.pick(editor.rows.value[2].key, deviceA), 'choose')
  assert.equal(editor.dirty.value, false)
  editor.apply(deviceA, 'controls', legacy)
  assert.equal(editor.rows.value[2].missingInputs, true)
  await editor.submit()
  assert.equal(instance.writes.length, 0)
  editor.undo()
  const action = editor.rows.value[2]
  editor.change(action, action.options[0].value, { channel: 4 })
  editor.change(editor.rows.value[2], action.options[1].value, {})
  await editor.submit()
  assert.equal('fixedInputs' in instance.writes[0].binding.members[0], false)
  assert.deepEqual(instance.writes[0].binding.sourceLinks, [])
})

test('unreadable action metadata cannot be treated as a known missing parameter or erase an old mapping', async t => {
  const legacy = { ...waterTemplate, objectType: 'product', templateOnly: true, members: [], productMappings: [relay] }
  const { state, writes } = await openSources(t, true, legacy, [], props => {
    withChannel(props)
    props.providers = [{ providerId: 'product', metadata: { properties: meterProduct.properties } }, { status: 'unavailable' }]
  })
  const [flow, , action] = state.rows.value
  assert.equal(action.missing, true)
  assert.equal(action.missingInputs, false)
  state.change(flow, flow.options[0].value)
  await state.submit()
  assert.deepEqual(writes[0].binding.productMappings[0], relay)
})

test('picking any row inherits complete purposes together and undo restores the whole draft', async t => {
  for (const index of [0, 1, 2]) {
    const { state, writes, posts } = await openSources(t, false, undefined, [mixedPreset], withControl)
    const key = state.rows.value[index].key
    assert.equal(await state.pick(key, deviceA), 'applied')
    assert.ok(state.rows.value.every(row => row.inherited && row.chosen))
    assert.equal(state.rows.value[2].changedControl, true)
    assert.equal(state.carried.value, 3)
    state.undo()
    assert.ok(state.rows.value.every(row => !row.chosen && !row.hint))
    assert.equal(state.dirty.value, false)
    assert.equal(await state.pick(key, deviceA), 'applied')
    await state.submit()
    assert.deepEqual(posts, [])
    assert.deepEqual(writes[0].binding.members, [])
    assert.deepEqual(writes[0].binding.sourceLinks.map(link => link.relationId), ['observes', 'controls'])
  }
})

test('a conflicting or restricted secondary purpose cannot block a complete primary purpose', async t => {
  const controls = { ...mixedPreset, id: 'other', productMappings: mixedPreset.productMappings.slice(2) }
  for (const [templates, source] of [[[mixedPreset, controls], deviceA], [[mixedPreset], { ...deviceA, mappingKinds: ['property'] }]]) {
    const { state } = await openSources(t, false, undefined, templates, withControl)
    assert.equal(await state.pick(state.rows.value[1].key, source), 'applied')
    assert.equal(state.carried.value, 2)
    assert.equal(state.rows.value[2].changedControl, false)
  }
})

test('one device can supply separate monitoring and control presets without replacing either purpose', async t => {
  const { state, writes, posts } = await openSources(t, false, undefined, [mixedPreset], withControl)
  const [flow, , action] = state.rows.value
  assert.equal(await state.pick(flow.key, { ...deviceA, relationId: 'observes' }), 'applied')
  const key = state.sources.value[0].key
  const [candidate] = state.presetsFor(state.rows.value[2], key)
  assert.equal(candidate.relationId, 'controls')
  assert.equal(candidate.pinned, undefined)
  assert.equal(state.rows.value[2].changedControl, false)
  assert.equal(await state.pick(action.key, deviceA), 'applied')
  assert.equal(state.rows.value[2].changedControl, true)
  assert.ok(state.rows.value.every(row => row.inherited))
  state.undo()
  assert.equal(state.rows.value[2].chosen, undefined)
  assert.ok(state.rows.value[0].inherited)
  state.apply(deviceA, candidate.relationId, candidate.defaults[0])
  state.apply(deviceA, 'observes')
  assert.equal(state.rows.value[0].chosen, undefined)
  assert.ok(state.rows.value[2].inherited)
  state.undo()
  await state.submit()
  assert.deepEqual(posts, [])
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].binding.sourceLinks.map(link => link.relationId), ['observes', 'controls'])
  assert.ok(writes[0].binding.sourceLinks.every(link => link.mappingOnly))
})

test('preview and remove affect only the selected purpose and keep the other revision intact', async t => {
  const newer = { ...mixedPreset, revision: 2 }
  const initial = linksFor(deviceA, mixedPreset, sourceRelations)
  for (const links of [initial.slice(0, 1), initial]) {
    const { state, writes } = await openSources(t, false, {
      objectType: 'facility', objectId: 'F1', enabled: true, businessTypeId: waterType, members: [], revision: 7,
      sourceLinks: links, modelRevision: 4, preset: mixedPreset,
    }, [newer], withControl)
    const key = state.sources.value[0].key
    const [current] = state.presetsFor(state.rows.value[0], key)
    assert.equal(current.update.revision, 2)
    state.apply(deviceA, current.relationId, current.update)
    const [control] = state.presetsFor(state.rows.value[2], key)
    assert.equal(control.pinned?.templateRevision, links.length === 1 ? undefined : 1)
    await state.submit()
    assert.deepEqual(writes[0].binding.sourceLinks.map(link => [link.relationId, link.templateRevision]),
      links.map(link => [link.relationId, link.relationId === 'observes' ? 2 : 1]))
    state.apply(deviceA, current.relationId)
    await state.submit()
    assert.deepEqual(writes[1].binding.sourceLinks.filter(link => link.relationId === 'controls'),
      writes[0].binding.sourceLinks.filter(link => link.relationId === 'controls'))
  }
})

test('row selection inherits the matching relation only and can undo the whole fill before saving', async t => {
  const preset = { ...bothReadings, productMappings: [...bothReadings.productMappings,
    { id: 'action', memberId: 'open', source: meterProduct.functions[0].expands.templateMemberSource }] }
  const { state, writes } = await openSources(t, false, undefined, [preset])
  const key = state.rows.value[0].key
  assert.equal(await state.pick(key, { ...deviceA, relationId: 'controls' }), 'empty')
  assert.equal(await state.pick(key, deviceA), 'applied')
  assert.equal(state.carried.value, 2)
  assert.ok(state.rows.value.every(row => row.inherited && row.selectedKey === row.chosen.sourceKey))
  state.undo()
  assert.equal(state.dirty.value, false)
  assert.equal(state.carried.value, 0)
  assert.ok(state.rows.value.every(row => !row.chosen && !row.hint))
  await state.pick(key, deviceA)
  await state.submit()
  assert.equal(state.canUndo.value, false)
  assert.deepEqual(writes[0].binding.members, [])
  assert.deepEqual(writes[0].binding.sourceLinks.map(link => link.relationId), ['observes'])
})

test('a device without a preset is only a hint until a member is chosen; lower rows can use independent devices', async t => {
  const { state, writes } = await openSources(t, false, undefined, [bothReadings])
  const [flow, total] = state.rows.value
  assert.equal(await state.pick(flow.key, deviceC), 'choose')
  assert.ok(state.rows.value.every(row => row.hint.label === 'C' && !row.chosen))
  assert.equal(state.canSave.value, false)
  assert.equal(state.dirty.value, false)
  const first = state.rows.value[0]
  state.change(first, first.options[0].value)
  const partial = await state.submit()
  assert.equal(partial.members.length, 1)
  assert.equal(partial.members[0].source.objectId, 'C')
  assert.deepEqual(partial.sourceLinks, [])
  const { state: reopened, writes: mixed } = await openSources(t, false, partial, [bothReadings])
  assert.equal(reopened.rows.value[1].hint.label, 'C')
  assert.equal(await reopened.pick(total.key, deviceA), 'choose')
  assert.equal(reopened.rows.value[1].hint.label, 'A')
  assert.equal(reopened.dirty.value, false)
  const second = reopened.rows.value[1]
  reopened.change(second, second.options.find(x => x.source.id === 'A' && x.title === 'difference').value)
  await reopened.submit()
  assert.deepEqual(mixed[0].binding.members.map(row => row.source.objectId), ['C', 'A'])
  assert.deepEqual(mixed[0].binding.sourceLinks, [])
  assert.equal(mixed[0].bindSources, false)
  assert.ok(mixed[0].binding.members.every(member => member.mappingOnly))
  assert.equal(writes.length, 1)
})

test('overriding an inherited reading on another device preserves the pinned reference and other rows', async t => {
  const { state } = await openSources(t, false, undefined, [bothReadings])
  await state.pick(state.rows.value[0].key, deviceA)
  await state.submit()
  const key = state.rows.value[1].key
  assert.equal(await state.pick(key, { type: 'device', id: 'B' }), 'choose')
  const row = state.rows.value[1]
  assert.equal(row.chosen.source.id, 'A')
  assert.equal(state.dirty.value, false)
  assert.equal(row.hint, undefined)
  const picked = row.options.find(x => x.source.id === 'B' && x.title === 'difference')
  state.change(row, picked.value)
  assert.equal(state.rows.value[1].chosen.source.id, 'B')
  assert.deepEqual(state.rows.value[1].presetKeys, state.rows.value[0].presetKeys)
  assert.equal(state.rows.value[1].restore, true)
  state.change(state.rows.value[1])
  assert.equal(state.rows.value[1].chosen.source.id, 'A')
  state.undo()
  assert.equal(state.rows.value[1].chosen.source.id, 'B')
  state.apply(deviceA, 'observes')
  assert.equal(state.rows.value[0].chosen, undefined)
  state.undo()
  const saved = await state.submit()
  assert.deepEqual(saved.sourceLinks.map(item => item.objectId), ['A'])
  assert.deepEqual(saved.members.map(item => item.source.objectId), ['B'])
})

test('partial, ambiguous and invalid preset matches never silently change other rows', async t => {
  const stale = { ...bothReadings, productMappings: [bothReadings.productMappings[0],
    { ...waterTemplate.productMappings[0], source: { ...waterTemplate.productMappings[0].source, memberId: 'lost' } }] }
  for (const [templates, index] of [[[waterTemplate], 0], [[bothReadings, { ...bothReadings, id: 'T2' }], 0],
    [[stale], 0]]) {
    const { state } = await openSources(t, false, undefined, templates)
    assert.equal(await state.pick(state.rows.value[index].key, deviceA), 'choose')
    assert.ok(state.rows.value.every(row => !row.chosen))
    assert.equal(state.canSave.value, false)
  }
})

test('entering from a linked device suggests only the selected relation and never adds a control implicitly', async t => {
  const action = { id: 'open', inputs: [], expands: { functionKind: 'action' } }
  const configure = props => {
    props.selectedSource = { ...deviceC, relationId: 'observes', mappingKinds: ['property'] }
    const get = props.request.get, models = props.request.models
    props.request.get = path => path.endsWith('/values/_model') ? ok({ ...model, functions: [action] }) : get(path)
    props.request.models = async type => [...await models(type), { providerId: 'native', metadata: { functions: [action] } }]
  }
  const { state } = await openSources(t, false, undefined, [bothReadings], configure)
  const [first, second, command] = state.rows.value
  assert.equal(first.hint.label, 'C')
  assert.equal(second.hint.label, 'C')
  assert.equal(command.hint, undefined)
  assert.equal(state.dirty.value, false)
  state.change(first, first.options[0].value)
  assert.equal(state.rows.value[2].hint, undefined)
  assert.equal(state.rows.value[2].changedControl, false)
  const saved = await state.submit()
  assert.equal(saved.members.length, 1)
  assert.equal(saved.members[0].relationId, 'observes')
  assert.deepEqual(saved.sourceLinks, [])
})

test('failed inline selection can retry and ignores a late response after the facility changes', async t => {
  const { state, props } = await openSources(t, false, undefined, [bothReadings])
  const original = props.request.models
  const key = state.rows.value[0].key
  props.request.models = async () => { throw Error('offline') }
  assert.equal(await state.pick(key, deviceA), 'unavailable')
  assert.equal(state.dirty.value, false)
  let finish
  props.request.models = () => new Promise(resolve => { finish = resolve })
  const pending = state.pick(key, deviceA)
  props.subject = { type: 'facility', id: 'F2' }
  await new Promise(resolve => setImmediate(resolve))
  finish(await original('device'))
  assert.equal(await pending, 'aborted')
  assert.equal(state.sources.value.length, 0)
  assert.equal(state.canUndo.value, false)
})

test('two possible sources require an explicit decision, save failures keep the draft and never retry', async t => {
  const { state, posts, props } = await openSources(t, false, undefined, [waterTemplate])
  await state.add(deviceA)
  const other = { type: 'device', id: 'B' }
  await state.add(other)
  state.apply(other, 'observes', waterTemplate)
  const row = state.rows.value[1]
  assert.equal(row.conflict, true)
  assert.equal(state.canSave.value, false)
  state.change(row, row.options.find(option => option.source.id === 'B').value)
  assert.equal(state.canSave.value, true)
  let calls = 0
  for (const [status, error] of [[403, 'saveError'], [409, 'stale'], [200, 'saveError']]) {
    props.request.put = async (path, draft) => {
      calls++
      assert.equal(path, '/relation/type-bindings')
      assert.equal(draft.bindSources, false)
      return { status, result: { revision: draft.revision } }
    }
    const before = calls
    assert.equal(await state.submit(), undefined)
    assert.equal(calls, before + 1)
    assert.deepEqual(posts, [])
    assert.equal(state.error.value, error)
    assert.equal(state.dirty.value, true)
  }
})

test('an unreadable pinned preset keeps other authorized mappings visible and the entire draft read-only until retry', async t => {
  const deviceB = { type: 'device', id: 'B' }
  const visible = { ...bothReadings, id: 'visible', productMappings: [bothReadings.productMappings[0]] }
  const links = [...linksFor(deviceA, waterTemplate, sourceRelations), ...linksFor(deviceB, visible, sourceRelations)]
  const control = { ...relay, relationId: 'controls', source: { ...relay.source, objectId: deviceB.id } }
  const saved = { objectType: 'facility', objectId: 'F1', enabled: true, businessTypeId: waterType, modelRevision: 4, revision: 7,
    sourceLinks: links, members: [control], effectiveMembers: [control, ...inheritedRows(links,
      new Map([waterTemplate, visible].map(item => [versionKey(item.id, item.revision), item])), sourceRelations)] }
  let denied = true
  const { state, writes } = await openSources(t, false, saved, [], props => {
    withControl(props)
    const get = props.request.get
    props.request.get = async path => {
      if (path.endsWith('/_templates')) return ok(path.includes('/B/') ? [visible] : [])
      if (path.includes('/revisions/')) return denied ? { status: 403 } : ok(waterTemplate)
      return get(path)
    }
  })
  const [flow, total, command] = state.rows.value
  assert.equal(state.presetBlocked.value, true)
  assert.equal(flow.chosen.source.id, 'B')
  assert.equal(command.chosen.source.id, 'B')
  assert.equal(command.changedControl, false)
  assert.equal(total.missing, true)
  assert.equal(total.chosen, undefined)
  assert.deepEqual(state.orphanSources.value, [])
  state.change(command)
  state.apply(deviceA, 'observes')
  assert.equal(await state.pick(total.key, deviceC), 'aborted')
  assert.equal(state.dirty.value, false)
  assert.equal(state.canSave.value, false)
  await state.submit()
  assert.equal(writes.length, 0)
  denied = false
  state.refresh.value++
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.presetBlocked.value, false)
  assert.equal(state.rows.value[1].chosen.source.id, 'A')
  assert.equal(state.dirty.value, false)
  state.change(state.rows.value[2])
  await state.submit()
  assert.deepEqual(writes[0].binding.sourceLinks, links)
})

test('a different binding, model or revision cannot substitute for an unavailable pinned preset', async t => {
  const original = { objectType: 'facility', objectId: 'F1', enabled: true, businessTypeId: waterType, modelRevision: 4,
    revision: 7, members: [], sourceLinks: linksFor(deviceA, waterTemplate, sourceRelations) }
  for (const mismatch of [{ id: 'other' }, { businessTypeId: 'other' }, { revision: 2 }, { modelRevision: 3 },
    { enabled: false }, { detached: true }, { templateOnly: false }]) {
    const wrong = { ...waterTemplate, ...mismatch }
    const { state } = await openSources(t, false, { ...original, preset: wrong }, [wrong])
    assert.equal(state.presetBlocked.value, true)
    assert.equal(state.rows.value[1].chosen, undefined)
    assert.deepEqual(state.orphanSources.value, [])
  }
})

test('a shared template never reveals an unlisted source or its control through the other source', async t => {
  const deviceB = { type: 'device', id: 'B' }
  const links = [linksFor(deviceA, mixedPreset, sourceRelations)[1], linksFor(deviceB, mixedPreset, sourceRelations)[0]]
  const saved = { objectType: 'facility', objectId: 'F1', enabled: true, businessTypeId: waterType, modelRevision: 4, revision: 7,
    sourceLinks: links, members: [], effectiveMembers: inheritedRows(links,
      new Map([[versionKey(mixedPreset.id, mixedPreset.revision), mixedPreset]]), sourceRelations) }
  const queried = []
  const { state } = await openSources(t, false, saved, [mixedPreset], props => {
    withControl(props)
    props.request.objects = async () => [deviceB]
    const models = props.request.models
    props.request.models = async (type, id) => { queried.push(id); return models(type, id) }
  })
  assert.deepEqual(queried, ['B'])
  assert.equal(state.presetBlocked.value, true)
  assert.deepEqual(state.sources.value.map(item => item.source.id), ['B'])
  assert.equal(state.rows.value[0].chosen.source.id, 'B')
  const action = state.rows.value[2]
  assert.equal(action.chosen, undefined)
  assert.equal(action.missing, true)
  assert.equal(action.changedControl, false)
  assert.equal(action.fixedInputs, undefined)
  assert.deepEqual(state.orphanSources.value, [])
})

test('an existing pinned source keeps its old selection until the user previews and saves the latest revision', async t => {
  const newer = { ...waterTemplate, revision: 2, productMappings: [
    { id: 'r', memberId: 'totalVolume', source: meterProduct.properties[3].expands.templateMemberSource },
  ] }
  const { state, writes } = await openSources(t, false, {
    objectType: 'facility', objectId: 'F1', enabled: true, businessTypeId: waterType, members: [], revision: 7,
    sourceLinks: linksFor(deviceA, waterTemplate, sourceRelations), modelRevision: 4, preset: waterTemplate,
  }, [newer])
  assert.equal(state.rows.value[1].chosen.entry.ref.id, 'positive_cumulative_traffic')
  assert.equal(state.dirty.value, false)
  const [pinned] = state.presetsFor(state.rows.value[1], state.sources.value[0].key)
  state.apply(deviceA, pinned.relationId, pinned.update)
  assert.equal(state.rows.value[1].chosen.entry.ref.id, 'difference')
  assert.equal(writes.length, 0)
  await state.submit()
  assert.equal(writes[0].revision, 7)
  assert.equal(writes[0].binding.sourceLinks[0].templateRevision, 2)
  assert.equal('mappingOnly' in writes[0].binding.sourceLinks[0], false)
  assert.deepEqual(writes[0].binding.members, [])
})

test('removing the last template member requires a replacement before submission', async t => {
  const { state, posts, writes } = await openSources(t, true, {
    ...waterTemplate, objectType: 'product', templateOnly: true, members: [],
  })
  state.change(state.rows.value[1])
  assert.equal(state.dirty.value, true)
  assert.equal(state.emptyTemplate.value, true)
  assert.equal(state.canSave.value, false)
  await state.submit()
  assert.deepEqual([posts, writes], [[], []])
  state.change(state.rows.value[0], state.rows.value[0].options[0].value)
  assert.equal(state.canSave.value, true)
})

test('product and selector reuse providers and count compatible targets rather than candidates', async t => {
  const providers = [{ name: 'meter', providerId: 'product', metadata: {
    properties: meterProduct.properties.slice(2).map((entry, i) => ({
      ...entry, name: '累计流量', description: i ? '正向减反向' : '正向读数',
    })),
  } }]
  let requests = 0
  const { state } = await openSources(t, true, undefined, [], props => {
    props.providers = providers
    props.request.models = async () => { requests++; return [] }
  })
  assert.equal(requests, 0)
  const choices = templateChoices(providers)
  const matches = templateTargets(model, 'product', waterType).filter(target => choices.some(choice => compatible(target, choice)))
  assert.deepEqual(state.groups.value.primary.map(row => row.target), matches)
  assert.deepEqual(state.groups.value.other.map(row => row.target.ref.id), ['flowRate'])
  const [total] = state.groups.value.primary
  assert.equal(total.chosen, undefined)
  assert.deepEqual(total.options.map(option => option.label), ['累计流量 (positive_cumulative_traffic)', '累计流量 (difference)'])
  assert.deepEqual(total.options.map(option => option.description), ['m³ · 正向读数', 'm³ · 正向减反向'])
  assert.equal(state.dirty.value, false)
})

test('empty, unreadable and incompatible product sources differ and old mappings remain visible', async t => {
  const noSources = await openSources(t, true, undefined, [], props => { props.providers = [] })
  assert.equal(noSources.state.templateEmpty.value, 'noSources')
  const failed = await openSources(t, true, undefined, [], props => { props.providers = [{ status: 'unavailable' }] })
  assert.equal(failed.state.loaded.value.incomplete, true)
  assert.equal(failed.state.templateEmpty.value, undefined)
  const unsupported = props => { props.providers = [{ metadata: { properties: [waterSource('speed', 'm/s')] } }] }
  const other = await openSources(t, true, undefined, [], unsupported)
  assert.equal(other.state.templateEmpty.value, 'noCompatible')
  const previous = await openSources(t, true, { ...waterTemplate, objectType: 'product', templateOnly: true, members: [] }, [], unsupported)
  assert.equal(previous.state.templateEmpty.value, undefined)
  assert.equal(previous.state.groups.value.primary[0].missing, true)
  assert.equal(previous.state.groups.value.primary[0].remove, true)
  const facility = await openSources(t, false)
  assert.equal(facility.state.groups.value.primary.length, model.properties.length)
  assert.equal(facility.state.groups.value.other.length, 0)
})

test('retry loads a failed saved source without replacing the mapping or starting inheritance', async t => {
  const original = { objectType: 'facility', objectId: 'F1', enabled: true, businessTypeId: waterType, revision: 7, modelRevision: 4,
    members: [{ ...waterTemplate.productMappings[0], relationId: 'observes', source: { ...waterTemplate.productMappings[0].source, objectId: 'A' } }] }
  let attempts = 0
  const { state, writes } = await openSources(t, false, original, [waterTemplate], props => {
    const read = props.request.models
    props.request.models = async (...args) => {
      if (!attempts++) throw new Error('Offline')
      return read(...args)
    }
  })
  assert.equal(state.sources.value[0].incomplete, true)
  assert.equal(state.rows.value[1].missing, true)
  await state.add(deviceA, true)
  assert.equal(attempts, 2)
  assert.equal(state.sources.value[0].incomplete, false)
  assert.equal(state.rows.value[1].chosen.source.id, 'A')
  assert.deepEqual(state.sources.value[0].links, [])
  assert.equal(state.dirty.value, false)
  assert.equal(writes.length, 0)
})

test('reselecting an unavailable source fetches its providers again and respects the explicit selection', async t => {
  const { state, props } = await openSources(t, false, undefined, [waterTemplate])
  const read = props.request.models
  props.request.models = async () => [{ providerId: 'device-data', status: 'unavailable' }]
  await state.add(deviceA)
  assert.equal(state.sources.value[0].incomplete, true)
  assert.equal(state.dirty.value, false)
  props.request.models = read
  await state.add(deviceA)
  assert.equal(state.sources.value[0].incomplete, false)
  assert.equal(state.rows.value[1].inherited, true)
})

test('control confirmation distinguishes same-name devices and commands', async t => {
  const action = id => ({ id, name: '开门', inputs: [], expands: { functionKind: 'action' } })
  const { state } = await openSources(t, false, undefined, [], props => {
    const get = props.request.get
    props.request.get = async path => path.endsWith('/values/_model') ? ok({ functions: [action('open')] }) : get(path)
    props.request.models = async () => [{ providerId: 'native', metadata: { functions: [action('open1'), action('open2')] } }]
  })
  for (const id of ['A', 'B']) await state.add({ type: 'device', id, name: '控制器' })
  const [row] = state.rows.value
  assert.equal(new Set(row.options.map(option => option.label)).size, 4)
  state.change(row, row.options[3].value)
  assert.equal(state.rows.value[0].changedControl, true)
  assert.equal(state.rows.value[0].chosen.label, '控制器 (B) / 开门 (open2)')
  assert.deepEqual(state.sources.value.map(item => item.label), ['控制器 (A)', '控制器 (B)'])
})

test('only explicitly read-only property candidates admit directionally lossless numeric types', () => {
  const field = (type, extras = {}, expands = { accessMode: 'read' }, kind = 'property') => ({
    ref: { id: 'value', kind }, metadata: { valueType: { type, unit: 'V', ...extras }, expands },
  })
  const source = field('int', {}, { accessMode: ['report'] })
  for (const mode of [{ accessMode: 'read' }, { accessMode: 'r' }, { accessMode: ['u'] }, { readOnly: true },
    { accessMode: ['report', 'read'] }, { accessMode: 'ru' }, { accessMode: 'report' }]) {
    assert.ok(matchesMember(field('double', { round: 'HALF_UP' }, mode), source))
    assert.ok(matchesMember(field('long', { scale: 0 }, mode), source))
  }
  assert.ok(compatible(field('double'), field('float')))
  assert.ok(compatible(field('double', { scale: 3 }), field('float', { scale: 2 })))
  assert.ok(compatible(field('double', { scale: 2 }), field('float', { scale: 2 })))
  assert.ok(compatible(field('double'), field('double', { scale: 2 })))
  assert.ok(compatible(field('double', { scale: 3 }), field('double', { scale: 2 })))
  assert.ok(compatible(field('double', { min: -5, max: 10 }), field('int', { min: -5, max: 10 })))
  assert.ok(matchesMember(field('double'), field('int', {}, {})))
  for (const mode of [{}, { accessMode: 'write' }, { accessMode: 'rw' }, { accessMode: 'readwrite' },
    { accessMode: ['read', 'write'] }, { accessMode: 'write', readOnly: true }, { accessMode: 'read', writable: true }]) {
    assert.equal(matchesMember(field('double', {}, mode), source), false, JSON.stringify(mode))
  }
  for (const [to, from] of [[field('double'), field('long')], [field('int'), field('double')],
    [field('int'), field('float')], [field('float'), field('int')], [field('double'), field('string')],
    [field('double', { unit: 'A' }), source], [field('double', { round: 'DOWN' }), source],
    [field('double', { min: 0 }), source], [field('double'), field('int', { max: 90 })],
    [field('double'), field('int', {}, { accessMode: 'write' })],
    [field('double'), field('int', {}, { accessMode: 'rw' })],
    [field('double'), field('int', {}, { accessMode: ['report', 'w'] })],
    [field('double'), field('int', {}, { numericRepresentation: 'decimal' })],
    [field('double', { scale: -1 }), source], [field('double', { scale: 2.5 }), source],
    [field('double'), field('float', { scale: -1 })], [field('double'), field('float', { scale: 0.5 })],
    [field('double', { scale: 1 }), field('float', { scale: 2 })], [field('double', { scale: 2 }), field('float')],
    [field('double', {}, {}, 'event'), field('int', {}, {}, 'event')]]) {
    assert.equal(matchesMember(to, from), false, JSON.stringify([to, from]))
  }
  const command = type => ({ ref: { id: 'set', kind: 'action' }, metadata: { inputs: [{ id: 'n', valueType: { type } }] } })
  assert.equal(compatible(command('double'), command('int')), false)
  assert.ok(compatible(command('int'), command('int')))
})

test('different floating point scales require read-only access and no loss of fractional digits', () => {
  const field = (scale, type = 'double', expands = { accessMode: 'read' }) =>
    ({ ref: { kind: 'property' }, metadata: { valueType: { type, scale }, expands } })
  assert.ok(matchesMember(field(3), field(2)))
  assert.ok(matchesMember(field(), field(2)))
  assert.ok(matchesMember(field(3, 'float'), field(2, 'float')))
  for (const mode of [{}, { accessMode: 'rw' }, { writable: true }]) {
    assert.ok(matchesMember(field(2, 'double', mode), field(2)))
    assert.ok(matchesMember(field(0, 'int', mode), field(undefined, 'int')))
    assert.ok(matchesMember(field(0, 'long', mode), field(undefined, 'long')))
    assert.equal(matchesMember(field(undefined, 'double', mode), field(2)), false)
    assert.equal(matchesMember(field(3, 'float', mode), field(2, 'float')), false)
  }
  assert.equal(matchesMember(field(3), field(2, 'double', { accessMode: 'w' })), false)
  assert.equal(matchesMember(field(3), field(2, 'double', { numericRepresentation: 'decimal' })), false)
  assert.equal(matchesMember(field(2), field(3)), false)
  assert.equal(matchesMember(field(2), field()), false)
  assert.equal(matchesMember(field(0, 'float'), field(1, 'float')), false)
})

test('product and instance share read-only numeric candidates without converting the source', async t => {
  const target = { properties: model.properties.map(item => ({ ...item, expands: { accessMode: 'read' } })) }
  const configure = props => {
    const { get, models } = props.request
    props.model = target
    props.request.get = path => path.endsWith('/values/_model') ? ok(target) : get(path)
    props.request.models = async type => {
      const [provider] = await models(type)
      const [flow, , total] = provider.metadata.properties
      const properties = [flow, total].map((item, index) => ({
        ...item, expands: { ...item.expands, accessMode: ['report'] },
        valueType: { ...item.valueType, ...(index ? { scale: 2 } : { type: 'int' }) },
      }))
      return [{ ...provider, metadata: { properties } }]
    }
  }
  const template = await openSources(t, true, undefined, [], configure)
  for (const row of template.state.rows.value) {
    assert.equal(row.options.length, 1)
    template.state.change(row, row.options[0].value)
  }
  const preset = await template.state.submit()
  const instance = await openSources(t, false, undefined, [preset], configure)
  assert.equal(await instance.state.pick(instance.state.rows.value[0].key, deviceA), 'applied')
  const [flow, total] = instance.state.rows.value
  assert.equal(flow.chosen.entry.metadata.valueType.type, 'int')
  assert.equal(total.chosen.entry.metadata.valueType.scale, 2)
  assert.ok(flow.inherited && total.inherited)
  const saved = await instance.state.submit()
  assert.deepEqual(saved.members, [])
  assert.equal(saved.sourceLinks.length, 1)
  assert.equal(saved.sourceLinks[0].mappingOnly, true)
})
