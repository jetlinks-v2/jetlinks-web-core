import assert from 'node:assert/strict'
import test from 'node:test'
import { resolve } from 'node:path'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import * as vue from 'vue'
import { createComponentLoader, createComponentRenderer, walk } from './helpers/componentRuntime.mjs'

const root = resolve(import.meta.dirname, '../src/object-capability')
const load = (file, overrides) => createDashboardLoader(overrides)(file)
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await vue.nextTick() } }
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
function mount(t, api, initial = {}) {
  const props = vue.reactive({ reference: { targetType: 'device' }, value: null, ...initial })
  const { useObjectReferenceOptions } = load(resolve(root, 'useObjectReferenceOptions.ts'), {
    './api': { objectCapabilitiesApi: () => api }, '../data-capability/request': { useDataCapabilityRequest: () => ({}) }
  })
  const scope = vue.effectScope(), state = scope.run(() => useObjectReferenceOptions(() => props, () => props.active !== false))
  t.after(() => scope.stop())
  return { props, state }
}

test('parameter references resolve names in one source batch and refresh the same ID with external input', async t => {
  const calls = []
  let currentName = '地区一'
  const props = vue.reactive({ fields: ['area', 'backup'].map(id => ({ id, valueType: { type: 'string' }, expands: { reference: { targetType: 'area' } } })),
    modelValue: { area: 'one', backup: 'one' } })
  const { useObjectParameterReferences } = load(resolve(root, 'useObjectParameterReferences.ts'), {
    './api': { objectCapabilitiesApi: () => ({ objects: async (type, ids) => { calls.push([type, ids]); return [{ id: 'one', name: currentName }] } }) },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
  })
  const scope = vue.effectScope(), state = scope.run(() => useObjectParameterReferences(() => props)), names = state.references; t.after(() => scope.stop())
  await flush(); assert.deepEqual(calls, [['area', ['one']]])
  assert.equal(names.value.area.items[0].name, '地区一'); assert.equal(names.value.backup.items[0].name, '地区一')
  props.modelValue = { area: 'one', backup: 'one', unrelated: 'typing' }; await flush(); assert.equal(calls.length, 1)
  currentName = '新地区名称'; state.refresh(); await flush(); assert.equal(calls.length, 2)
  assert.equal(names.value.area.items[0].name, '新地区名称')
  props.modelValue = { area: '', backup: 'one' }; await flush()
  assert.equal(names.value.area, undefined); assert.equal(props.modelValue.backup, 'one')
})

test('parameter references retain unavailable IDs and ignore late responses after draft changes', async t => {
  const pending = [], signals = []
  const props = vue.reactive({ fields: [{ id: 'area', valueType: { type: 'string' }, expands: { reference: { targetType: 'area' } } }], modelValue: { area: 'old' } })
  const { useObjectParameterReferences } = load(resolve(root, 'useObjectParameterReferences.ts'), {
    './api': { objectCapabilitiesApi: () => ({ objects: (type, ids, signal) => { const task = deferred(); pending.push(task); signals.push(signal); return task.promise } }) },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
  })
  const scope = vue.effectScope(), names = scope.run(() => useObjectParameterReferences(() => props)).references; t.after(() => scope.stop())
  props.modelValue.area = 'new'; await flush(); assert.equal(signals[0].aborted, true)
  pending[1].resolve([]); await flush()
  assert.equal(names.value.area.items[0].id, 'new'); assert.equal(names.value.area.items[0].unavailable, true)
  pending[0].resolve([{ id: 'old', name: '过期结果' }]); await flush(); assert.equal(names.value.area.items[0].id, 'new')
  assert.equal(props.modelValue.area, 'new')
})

test('parameter references retain the original display property projection and unavailable state', async t => {
  const property = { providerId: 'area', id: 'fullName' }
  const metadata = { id: 'fullName', name: '完整地区名称', valueType: { type: 'string' } }
  const props = vue.reactive({ fields: [{ id: 'area', valueType: { type: 'string' }, expands: { reference: { targetType: 'area', displayProperty: property } } }], modelValue: { area: 'one' } })
  let allowed = true
  const { useObjectParameterReferences } = load(resolve(root, 'useObjectParameterReferences.ts'), {
    './api': { objectCapabilitiesApi: () => ({
      objects: async () => [{ id: 'one', name: '地区一' }],
      models: async () => [{ providerId: 'area', identity: true, name: '地区', metadata: { properties: [metadata] } }],
      properties: async () => { if (!allowed) throw Error('denied'); return [{ property: 'fullName', value: '父地区 / 地区一' }] },
    }) },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
  })
  const scope = vue.effectScope(), state = scope.run(() => useObjectParameterReferences(() => props)), refs = state.references; t.after(() => scope.stop())
  await flush(); assert.equal(refs.value.area.items[0].display.value, '父地区 / 地区一')
  allowed = false; state.refresh(); await flush()
  assert.equal(refs.value.area.items[0].displayUnavailable, true)
  assert.equal(refs.value.area.items[0].name, '地区一'); assert.equal(props.modelValue.area, 'one')
})

test('reference popup waits for visible width and keeps ordinary close, reopen and selection behavior', async t => {
  const width = vue.ref(0)
  const select = vue.defineComponent({
    props: ['open'], emits: ['dropdownVisibleChange', 'change'],
    setup: (props, { emit }) => () => vue.h('reference-select', {
      open: props.open,
      visible: value => emit('dropdownVisibleChange', value), change: value => emit('change', value)
    })
  })
  const Component = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@vueuse/core': {
      watchDebounced() {}, useElementSize: () => ({ width }),
      watchOnce: (source, callback) => vue.watch(source, callback, { once: true })
    },
    '../../object-capability/useObjectReferenceOptions': { useObjectReferenceOptions: () => ({
      options: vue.ref([{ value: 'one', label: 'One', row: { id: 'one', name: 'One' } }]),
      displays: vue.ref(new Map()), loading: vue.ref(false), error: vue.ref(''), hasMore: vue.ref(false), search() {}, load() {}
    }) }
  })('components/ObjectOverview/ObjectReferenceSelect.vue').default
  const { renderer, root } = createComponentRenderer(), events = []
  const app = renderer.createApp({ setup: () => () => vue.h(Component, {
    reference: { targetType: 'device' }, label: 'Device',
    'onUpdate:value': value => events.push(['value', value]), onConfirm: () => events.push(['confirm'])
  }) })
  app.component('a-select', select)
  app.config.warnHandler = () => {}
  app.mount(root)
  t.after(() => app.unmount())
  const input = () => walk(root, node => node.type === 'reference-select')[0]
  assert.equal(input().props.open, false, 'hidden mounting must not measure an open popup')
  width.value = 220; await vue.nextTick()
  assert.equal(input().props.open, true)
  input().props.visible(false); await vue.nextTick()
  assert.equal(input().props.open, false)
  width.value = 0; await vue.nextTick()
  width.value = 320; await vue.nextTick()
  assert.equal(input().props.open, false, 'resizing must not reopen a dismissed popup')
  input().props.visible(true); await vue.nextTick()
  assert.equal(input().props.open, true)
  input().props.change('one'); await vue.nextTick()
  assert.deepEqual(events, [['value', 'one'], ['confirm']])
})

test('field mode keeps focus in the form and only optional references can be cleared', async t => {
  const width = vue.ref(0), events = [], required = vue.ref(true)
  let active
  const choices = ['Pump', 'Valve', 'Valve'].map((label, index) => ({
    value: String(index), label, row: { id: String(index), name: label }
  }))
  const Component = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@vueuse/core': {
      watchDebounced() {}, useElementSize: () => ({ width }),
      watchOnce: (source, callback) => vue.watch(source, callback, { once: true })
    },
    './ObjectSelectOption.vue': { __esModule: true, default: vue.defineComponent({
      props: ['hideIdentifier'], setup: props => () => vue.h('choice', { hidden: props.hideIdentifier })
    }) },
    '../../object-capability/useObjectReferenceOptions': { useObjectReferenceOptions: (_, enabled) => {
      active = enabled
      return { options: vue.ref(choices), displays: vue.ref(new Map()), loading: vue.ref(false), error: vue.ref(''), hasMore: vue.ref(false) }
    } }
  })('components/ObjectOverview/ObjectReferenceSelect.vue').default
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ setup: () => () => vue.h(Component, {
    reference: { targetType: 'device' }, mode: 'field', label: 'Device', placeholder: 'Find device',
    required: required.value, value: 'one', onSelect: value => events.push(value)
  }) })
  app.component('a-select', vue.defineComponent({
    setup: (_, { slots }) => () => vue.h('reference-input', choices.map(row => slots.option?.(row)))
  }))
  app.component('a-button', vue.defineComponent({ setup: () => () => vue.h('cancel-button') }))
  app.config.warnHandler = () => {}
  app.mount(root)
  t.after(() => app.unmount())
  const input = () => walk(root, node => node.type === 'reference-input')[0].props
  width.value = 360; await vue.nextTick()
  assert.equal(input().open, false)
  assert.equal(input().autofocus, false)
  assert.equal(input().placeholder, 'Find device')
  assert.equal(walk(root, node => node.type === 'cancel-button').length, 0)
  assert.equal(active(), false)
  assert.deepEqual(walk(root, node => node.type === 'choice').map(node => node.props.hidden), [true, false, false])
  input().onDropdownVisibleChange(true); await vue.nextTick()
  assert.equal(active(), true)
  input().onChange(undefined)
  assert.deepEqual(events, [])
  required.value = false; await vue.nextTick()
  input().onChange(undefined)
  assert.deepEqual(events, [null])
})

test('a closed reference field keeps its label without querying and discards results from dismissed searches', async t => {
  const requests = []
  const h = mount(t, { usageObjects: (params, signal) => {
    const task = deferred()
    requests.push({ ...task, params, signal })
    return task.promise
  } }, { active: false, mode: 'field', selection: { usageId: 'workflow', businessTypeId: 'facility' }, value: 'one', valueLabel: 'Pump' })
  await flush()
  assert.equal(requests.length, 0)
  assert.equal(h.state.options.value[0].label, 'Pump')
  assert.equal(h.state.options.value[0].disabled, true)
  h.props.active = true; await flush()
  requests[0].resolve({ data: [{objectId: 'one', name: 'Pump'}] }); await flush()
  assert.equal(h.state.options.value[0].disabled, false)
  h.state.search('Valve'); await flush()
  assert.deepEqual(h.state.options.value, [])
  assert.equal(requests[1].params.keyword, 'Valve')
  h.props.active = false; await flush()
  assert.equal(requests[1].signal.aborted, true)
  requests[1].resolve({ data: [{objectId: 'two', name: 'Valve'}] }); await flush()
  assert.deepEqual(h.state.options.value.map(option => option.label), ['Pump'])
  h.props.active = true; await flush()
  assert.equal(requests[2].params.keyword, undefined)
  assert.equal(requests[2].params.cursor, undefined)
  requests[2].resolve({ data: [] }); await flush()
  assert.equal(h.state.options.value[0].disabled, true)
})

test('closing a field retains only the selected label within the same reference scope', async t => {
  const id = '2056924084996218880'
  let reads = 0
  const h = mount(t, {
    queryObjects: async () => {
      reads++
      return { total: 2, data: [{ id: 'other', name: 'Other' }, { id, name: 'Selected pump' }] }
    }
  }, { mode: 'field' })
  await flush()
  h.props.value = id
  h.props.active = false
  await flush()
  assert.equal(reads, 1)
  assert.deepEqual(h.state.options.value.map(({ label, disabled }) => [label, disabled]), [['Selected pump', true]])
  h.props.valueLabel = 'Updated name'
  await flush()
  assert.equal(h.state.options.value[0].label, 'Updated name')
  h.props.valueLabel = undefined
  h.props.reference = { targetType: 'space' }
  await flush()
  assert.equal(h.state.options.value[0].label, id)
  assert.equal(reads, 1)
})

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

test('usage candidates keep original IDs, continue filtered empty pages and never authorize a saved out-of-scope value', async t => {
  const calls = [], id = '2056924084996218880'
  const h = mount(t, {
    objects: async () => { throw Error('unscoped value lookup must not run') },
    queryObjects: async () => { throw Error('unscoped candidate query must not run') },
    usageObjects: async query => {
      calls.push(query)
      return query.cursor ? { data: [{ objectType: 'device', objectId: id, businessTypeId: 'facility', name: 'Pump' }] }
        : { data: [], nextCursor: 'next' }
    }
  }, { selection: { usageId: 'workflow', businessTypeId: 'facility' }, value: 'outside' })
  await flush()
  assert.equal(h.state.hasMore.value, true)
  assert.equal(h.state.options.value[0].disabled, true)
  await h.state.load()
  assert.deepEqual(calls.map(query => [query.usageId, query.businessTypeId, query.objectType, query.cursor]),
    [['workflow', 'facility', 'device', undefined], ['workflow', 'facility', 'device', 'next']])
  assert.deepEqual(h.state.options.value.map(row => [row.value, row.disabled]), [['outside', true], [id, false]])
  assert.equal(h.props.value, 'outside')
  assert.equal(h.state.hasMore.value, false)
})

test('usage scope changes abort prior pages and keyword searches restart scoped cursors', async t => {
  const pending = []
  const h = mount(t, { usageObjects: (query, signal) => {
    const task = deferred(); pending.push({ ...task, query, signal }); return task.promise
  } }, { selection: { usageId: 'workflow', businessTypeId: 'old' } })
  h.props.selection = { usageId: 'workflow', businessTypeId: 'new' }; await flush()
  assert.equal(pending[0].signal.aborted, true)
  pending[1].resolve({ data: [{ objectId: 'new', objectType: 'device', name: 'Current' }] }); await flush()
  pending[0].resolve({ data: [{ objectId: 'old', objectType: 'device', name: 'Stale' }] }); await flush()
  assert.deepEqual(h.state.options.value.map(row => row.value), ['new'])
  h.state.search('Pump'); await flush()
  pending[2].resolve({ data: [], nextCursor: 'second' }); await flush()
  const loading = h.state.load(); pending[3].resolve({ data: [{ objectId: 'pump', objectType: 'device' }] }); await loading
  assert.equal(pending[3].query.cursor, 'second')
  h.state.search('Valve'); await flush()
  assert.equal(pending[4].query.cursor, undefined)
  pending[4].resolve({ data: [{ objectId: 'valve', objectType: 'device' }] }); await flush()
  assert.equal(pending[4].query.keyword, 'Valve')
  assert.deepEqual(h.state.options.value.map(row => row.value), ['valve'])
})

test('failed usage queries retry the same scope without falling back to unfiltered objects', async t => {
  let fail = true
  const calls = []
  const h = mount(t, {
    usageObjects: async query => { calls.push(query); if (fail) { fail = false; throw Error('denied') } return { data: [] } },
    queryObjects: async () => { throw Error('unfiltered fallback') },
    objects: async () => { throw Error('unfiltered saved value') }
  }, { selection: { usageId: 'workflow', businessTypeId: 'facility' } })
  await flush()
  assert.equal(h.state.error.value, 'denied')
  assert.deepEqual(h.state.options.value, [])
  await h.state.load()
  assert.equal(h.state.error.value, '')
  assert.equal(calls.length, 2)
  assert.ok(calls.every(query => query.businessTypeId === 'facility' && query.cursor === undefined))
})

test('usage API keeps purpose, category and native type in separate request parameters', async () => {
  const calls = []
  const { objectCapabilitiesApi } = load(resolve(root, 'api.ts'), {
    '../utils/json': { parseJsonResponseWithPrecision: value => value },
    '../data-capability/request': { getDataCapabilityRequest: context => context.request }
  })
  const api = objectCapabilitiesApi({ request: { get: async (...args) => {
    calls.push(args)
    const data = args[0].endsWith('/_types')
      ? [{ id: 'facility', name: 'Facility', sourceTypes: ['device'] }, { id: 'empty', sourceTypes: [] }, { id: 'legacy' }]
      : []
    return { status: 200, result: { data } }
  } } })
  const types = await api.usageTypes('workflow', 'cursor')
  assert.deepEqual(types.data.map(type => type.sourceTypes), [['device'], [], undefined])
  await api.usageTypes('facility', undefined, undefined, 100)
  await api.usageObjects({ usageId: 'workflow', businessTypeId: 'facility', objectType: 'device', keyword: 'Pump' })
  assert.deepEqual(calls.map(([url, params]) => [url, params]), [
    ['/relation/object-usages/_types', { usageId: 'workflow', cursor: 'cursor', limit: 50 }],
    ['/relation/object-usages/_types', { usageId: 'facility', cursor: undefined, limit: 100 }],
    ['/relation/object-usages/_objects', { usageId: 'workflow', businessTypeId: 'facility', objectType: 'device', keyword: 'Pump', limit: 50 }]
  ])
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

test('participation keeps slots and original identity, batches only visible same-source context and preserves unknowns', async () => {
  const { referencePropertyKeys, referenceValue, resolveReferenceNames } = load(resolve(root, 'references.ts'))
  const member = (id, expands, providerId = 'source') => ({ ref: { type: 'arrangement', kind: 'property', id, providerId }, metadata: { id, valueType: { type: 'string' }, expands } })
  const context = member('case', { reference: { targetType: 'plan' } })
  const actor = member('actor', { reference: { targetType: 'device', reverse: true }, semanticRole: 'execution:primary', participation: { contextProperty: 'case' } })
  const backup = member('backup', { ...actor.metadata.expands, semanticRole: 'execution:backup' })
  const members = [context, actor, backup], values = new Map([['case', 'north']]), record = { type: 'arrangement', id: 'A' }
  assert.deepEqual(referencePropertyKeys(actor, members), ['actor', 'case'])
  const projected = [actor, backup].map(field => referenceValue(field, 'R001', values, record, members))
  assert.deepEqual(projected.map(row => row.links[0].role), ['execution:primary', 'execution:backup'])
  assert.deepEqual(projected.map(row => row.links[0].slotId), ['actor', 'backup'])
  assert.equal(projected[0].links[0].reverse, true)
  const calls = []
  const resolved = await resolveReferenceNames(projected, async (type, ids) => { calls.push([type, ids]); return ids.map(id => ({ id, name: `${type} ${id}` })) })
  assert.deepEqual(calls, [['device', ['R001']], ['plan', ['north']]])
  assert.equal(resolved[0].links[0].context.name, 'plan north')
  assert.deepEqual(projected[0].links[0].record, record)
  for (const visible of [[actor], [actor, { ...context, ref: { ...context.ref, providerId: 'other' } }]]) {
    assert.deepEqual(referencePropertyKeys(actor, visible), ['actor'])
    assert.equal(referenceValue(actor, 'R001', values, record, visible).links[0].context, undefined)
  }
  assert.equal(referenceValue(actor, 'R001', new Map(), undefined, members).links[0].record, undefined)
  assert.equal(referenceValue(context, 'north', values, record, members).links, undefined, 'ordinary references are not role facts')
})

test('association discovery retries, keeps owner pages separate and rejects late responses after object changes', async t => {
  const calls = [], pending = []; let failDiscovery = true
  const { useObjectAssociations } = load(resolve(root, 'useObjectAssociations.ts'), {
    './api': { objectCapabilitiesApi: () => ({
      associationEndpoints: async () => { if (failDiscovery) { failDiscovery = false; throw Error('unavailable') } return [
        { usageId: 'assignment', ownerType: 'plan' }, { usageId: 'assignment', ownerType: 'case' }] },
      associationReferences: (query, signal) => { const task = deferred(); calls.push({ query, signal }); pending.push(task); return task.promise }
    }) }, '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    'vue-i18n': { useI18n: () => ({ t: id => id }) },
    '../components/Form/metadata': { createMetadataForm: () => ({ fields: [], values: {} }) }
  })
  const object = vue.shallowRef({ type: 'device', id: 'R001' }), scope = vue.effectScope()
  const state = scope.run(() => useObjectAssociations(object)); t.after(() => scope.stop())
  await flush(); assert.equal(state.error.value, 'unavailable')
  await state.retry(); await flush()
  pending[0].resolve({ data: [{ id: 'A' }], nextCursor: 'next' }); await flush()
  const next = state.load(true); assert.equal(calls[1].query.cursor, 'next')
  state.selected.value = state.options.value[1].value; await flush()
  assert.equal(calls[1].signal.aborted, true)
  assert.equal(calls[2].query.ownerType, 'case'); assert.equal(calls[2].query.cursor, undefined)
  pending[2].resolve({ data: [{ id: 'B' }] }); await flush()
  pending[1].resolve({ data: [{ id: 'wrong' }] }); await next
  assert.deepEqual(state.rows.value, [{ id: 'B' }])
  object.value = { type: 'device', id: 'R002' }; await flush()
  assert.deepEqual(state.rows.value, []); assert.equal(calls.at(-1).query.target.id, 'R002')
  const active = calls.at(-1); scope.stop(); assert.equal(active.signal.aborted, true)
})

test('navigation defaults must be explicit and unique within the authorized source and target', () => {
  const { defaultNavigationReference } = load(resolve(root, 'references.ts'))
  const field = (id, hint, type = 'space', targetType = 'area') => ({
    ref: { type, providerId: type, kind: 'property', id },
    metadata: { expands: { readOnly: true, reference: { targetType, defaultNavigation: hint } } }
  })
  const local = field('areaId')
  const inherited = field('calculated', true)
  const pick = rows => defaultNavigationReference('space', 'area', rows)
  assert.equal(pick([local, inherited, field('other', true, 'device'), field('parent', true, 'space', 'space')]), inherited)
  assert.equal(pick([inherited, local]), inherited)
  assert.equal(pick([local]), undefined)
  assert.equal(pick([field('effectiveAreaId', 'true')]), undefined)
  assert.equal(pick([inherited, field('alternative', true)]), undefined)
  assert.equal(pick([]), undefined)
})

test('tree directory references render hierarchical tree data, filter locally with ancestors, and respect restricted scopes', async t => {
  const calls = []
  const treeRows = [
    {
      id: 'cn', name: '中国', code: '100000',
      children: [
        { id: 'cq', name: '重庆', code: '500000', children: [{ id: 'yb', name: '渝北区', code: '500112', i18nMessages: { name: { en: 'Yubei District' } } }] },
        { id: 'sc', name: '四川省', code: '510000', children: [{ id: 'cd', name: '成都市', code: '510100' }] },
      ],
    },
  ]
  const directory = { mode: 'tree', load: async () => { calls.push('tree'); return treeRows } }
  const h = mount(t, { queryObjects: async () => { calls.push('query'); return { data: [], total: 0 } } }, {
    active: false, mode: 'field', reference: { targetType: 'area' }, directory, value: 'yb', valueLabel: '渝北区', locale: 'zh',
  })
  await flush()
  assert.equal(h.state.treeMode.value, true)
  assert.equal(calls.length, 0)
  assert.equal(h.state.treeData.value[0].label, '渝北区')
  assert.equal(h.state.treeData.value[0].disabled, true)

  h.props.active = true; await flush()
  assert.deepEqual(calls, ['tree'])
  assert.equal(h.state.treeData.value[0].value, 'cn')
  assert.equal(h.state.treeData.value[0].children[0].children[0].value, 'yb')
  assert.equal(h.state.treeData.value[0].children[0].children[0].disabled, false)

  h.state.search('500112'); await flush()
  assert.deepEqual(calls, ['tree'], 'tree search filters in memory without re-fetching')
  assert.deepEqual(h.state.filteredExpandedKeys.value, ['cn', 'cq'])
  assert.equal(h.state.treeData.value[0].children.length, 1)
  assert.equal(h.state.treeData.value[0].children[0].value, 'cq')

  h.props.locale = 'en'; await flush()
  assert.equal(h.state.treeData.value[0].children[0].children[0].label, 'Yubei District')

  h.props.valueLabel = undefined
  h.props.active = false; await flush()
  assert.equal(h.state.treeData.value[0].label, 'Yubei District')

  // Scoped usage / matchCurrent must not bypass restricted candidates with the full tree.
  h.props.reference = { targetType: 'area', matchCurrent: true }; await flush()
  assert.equal(h.state.treeMode.value, false)
})

test('ObjectReferenceSelect renders a-tree-select for tree directories and expands ancestors of the selected node', async t => {
  const width = vue.ref(200), events = []
  const treeRows = [
    { id: 'cn', name: '中国', children: [{ id: 'cq', name: '重庆', children: [{ id: 'yb', name: '渝北区' }] }] },
  ]
  const modules = new Map([['geo', { objectPresentations: { area: { typeId: 'area', fields: [], directory: { mode: 'tree', load: async () => treeRows } } } }]])
  const Component = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key, locale: vue.ref('zh') }) },
    '@vueuse/core': {
      watchDebounced() {}, useElementSize: () => ({ width }),
      watchOnce: (source, callback) => vue.watch(source, callback, { once: true }),
    },
    '../IconValue/ObjectTypeIcon.vue': { __esModule: true, default: vue.defineComponent({ setup: () => () => vue.h('icon') }) },
    '../../object-capability/api': { objectCapabilitiesApi: () => ({ objects: async () => [], queryObjects: async () => ({ data: [], total: 0 }) }) },
    '../../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    '../utils/module-registry-state': { moduleRegistry: { getAllModules: () => modules, onChange: () => () => {} } },
  })('components/ObjectOverview/ObjectReferenceSelect.vue').default
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ setup: () => () => vue.h(Component, {
    reference: { targetType: 'area' }, mode: 'field', label: '地区', value: 'yb', valueLabel: '渝北区',
    'onUpdate:value': value => events.push(['value', value]),
    onSelect: item => events.push(['select', item]),
  }) })
  app.component('a-tree-select', vue.defineComponent({
    props: ['treeData', 'treeExpandedKeys', 'open', 'dropdownMatchSelectWidth'],
    emits: ['dropdownVisibleChange', 'change', 'search'],
    setup: (props, { emit }) => () => vue.h('tree-select-stub', {
      treeData: props.treeData,
      expanded: props.treeExpandedKeys,
      open: props.open,
      matchWidth: props.dropdownMatchSelectWidth,
      toggle: value => emit('dropdownVisibleChange', value),
      pick: value => emit('change', value),
      search: value => emit('search', value),
    }),
  }))
  app.component('a-select', vue.defineComponent({ setup: () => () => vue.h('flat-select-stub') }))
  app.config.warnHandler = () => {}
  app.mount(root)
  t.after(() => app.unmount())
  const stub = () => walk(root, node => node.type === 'tree-select-stub')[0]
  assert.ok(stub(), 'expected a-tree-select to render for area')
  assert.equal(walk(root, node => node.type === 'flat-select-stub').length, 0)
  assert.equal(stub().props.matchWidth, false, 'narrow inline field unlocks dropdown width')
  stub().props.toggle(true); await flush()
  assert.deepEqual(stub().props.expanded, ['cn', 'cq'])
  stub().props.pick('cq'); await flush()
  assert.deepEqual(events[0], ['value', 'cq'])
  assert.equal(events[1][1].name, '重庆')
})
