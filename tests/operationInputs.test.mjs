import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { Subject } from 'rxjs'
import { createComponentLoader, createComponentRenderer, flush, walk, textContent } from './helpers/componentRuntime.mjs'

const object = { type: 'device', id: 'pump-1', name: '北区消防泵' }
const property = (id, type = 'string', expands) => ({ id, name: id, valueType: { type }, expands })
const member = (fields = [property('pressure', 'double'), property('enabled', 'boolean')]) => ({
  ref: { type: 'device', providerId: 'control', kind: 'action', id: 'configure' }, name: '调整运行参数', metadata: { inputs: fields },
})
const binding = { version: 1, operation: { capabilityId: 'pump.configure', version: 1 } }

function fixture(existing) {
  const store = existing || new Map([['userId', 'operator-a']])
  const scope = { project: 'north-park', api: '/api', blocked: false, writes: 0 }
  const stubs = {
    '@jetlinks-web/utils': { LocalStore: {
      get(key) { if (scope.blocked) throw Error('storage unavailable'); return structuredClone(store.get(key)) },
      set(key, value) { if (scope.blocked) throw Error('quota exceeded'); scope.writes++; store.set(key, structuredClone(value)) },
    } },
    '../utils/project-path': { getProjectIdFromLocation: () => scope.project },
    '../utils/project-storage': { isProjectStorageEnabled: () => true },
    '../utils/request-context': { getRequestBaseApi: () => scope.api },
    'vue-i18n': { useI18n: () => ({ t: (key, params) => key + (params ? JSON.stringify(params) : ''), locale: vue.ref('zh') }) },
    '../../object-capability/useObjectParameterReferences': { useObjectParameterReferences: () => ({ references: vue.ref({}), refresh() {} }) },
  }
  const load = createComponentLoader(stubs)
  return { store, scope, stubs, load, memory: load('object-capability/operationInputMemory.ts').operationInputMemory }
}

test('submitted ordinary values survive a new preference instance and remain isolated by real identity and scope', () => {
  const f = fixture(), m = member()
  f.memory(object, m, binding).remember({ pressure: 0, enabled: false, undeclared: 'ignored' })
  assert.deepEqual(f.memory(object, m, binding).read(), { pressure: 0, enabled: false })
  for (const [o, action] of [[{ ...object, id: 'pump-2' }, m], [{ ...object, type: 'facility' }, m],
    [object, { ...m, ref: { ...m.ref, providerId: 'other' } }], [object, { ...m, ref: { ...m.ref, id: 'stop' } }]]) {
    assert.deepEqual(f.memory(o, action, binding).read(), {})
  }
  const old = f.memory(object, m, binding)
  f.store.set('userId', 'operator-b')
  assert.deepEqual(old.read(), {}); old.remember({ pressure: 99 }); old.forget()
  assert.deepEqual(f.memory(object, m, binding).read(), {})
  f.store.set('userId', 'operator-a'); f.scope.project = 'south-park'
  assert.deepEqual(f.memory(object, m, binding).read(), {})
  f.scope.project = 'north-park'; f.scope.api = '/other-api'
  assert.deepEqual(f.memory(object, m, binding).read(), {})
  f.scope.api = '/api'
  assert.deepEqual(old.read(), { pressure: 0, enabled: false })
  old.forget(); assert.deepEqual(old.read(), {})
})

test('current bindings and model revisions take precedence over browser input preferences', () => {
  const f = fixture(), m = member()
  f.memory(object, m, binding).remember({ pressure: 0.5 })
  assert.deepEqual(f.memory(object, member([property('pressure', 'string')]), binding).read(), {})
  assert.deepEqual(f.memory(object, m, { ...binding, config: { object: { objectId: 'other' } } }).read(), {})
  for (const configured of [{ kind: 'parameter', parameterId: 'pressure' }, { kind: 'literal', value: 0.2 }, 0.2]) {
    const preference = f.memory(object, m, { ...binding, input: { pressure: configured } })
    preference.remember({ pressure: 0.9, enabled: false })
    assert.deepEqual(preference.read(), { enabled: false }, 'configured inputs are never replaced by remembered values')
  }
})

test('passwords, nested credentials, unknown structures and readonly values are excluded; declared JSON stays literal', () => {
  const f = fixture()
  const fields = [property('password', 'password'), property('readonly', 'string', { readOnly: true }), property('locked', 'string', { writable: false }),
    property('notInsertable', 'string', { insertable: false }), property('opaque', 'object'),
    { id: 'credentials', valueType: { type: 'object', properties: [property('name'), property('password', 'password')] } },
    { id: 'nested', valueType: { type: 'array', elementType: { type: 'object', properties: [property('password', 'password')] } } },
    { id: 'rows', valueType: { type: 'array', elementType: { type: 'boolean' } } },
    { id: 'payload', valueType: { type: 'object', properties: [property('kind'), property('label')] } }]
  const preference = f.memory(object, member(fields), binding)
  preference.remember({ password: 'secret', readonly: 'private', locked: 'private', notInsertable: 'private', opaque: { value: 1 },
    credentials: { name: 'operator', password: 'secret' }, nested: [{ password: 'secret' }], rows: [false, true],
    payload: { kind: 'context', label: 'literal input' } })
  assert.deepEqual(preference.read(), { rows: [false, true], payload: { kind: 'context', label: 'literal input' } })
  assert.doesNotMatch(JSON.stringify([...f.store]), /secret|private|operator"/)
  preference.remember({ payload: { kind: 'context', undeclared: 'secret' } })
  assert.deepEqual(preference.read(), {})
})

test('preferences are bounded and storage, serialization or absent identity never prevent an operation', () => {
  const f = fixture(), m = member([property('text')])
  f.memory(object, m, binding).remember({}); f.memory(object, m, binding).forget()
  assert.equal(f.scope.writes, 0, 'an action without remembered inputs does not write browser storage')
  for (let n = 0; n < 33; n++) f.memory({ ...object, id: String(n) }, m, binding).remember({ text: String(n) })
  assert.deepEqual(f.memory({ ...object, id: '0' }, m, binding).read(), {})
  assert.equal([...f.store.values()].find(Array.isArray).length, 32)
  const preference = f.memory(object, m, binding)
  preference.remember({ text: 'a'.repeat(32769) }); assert.deepEqual(preference.read(), {})
  f.scope.blocked = true
  assert.doesNotThrow(() => { preference.read(); preference.remember({ text: 'x' }); preference.forget() })
  f.scope.blocked = false; f.store.delete('userId')
  const writes = f.scope.writes
  f.memory(object, m, binding).remember({ text: 'anonymous' })
  assert.equal(f.scope.writes, writes)
  const circular = {}; circular.loop = circular
  assert.doesNotThrow(() => f.memory(object, m, circular).remember({ text: 'x' }))
})

function mountParameters(t, fields, initial = {}, { asPanel = false, store, inlineArrays = false } = {}) {
  const f = fixture(store), { load, stubs } = f
  const UI = vue.defineComponent({ inheritAttrs: false, setup: (_props, { attrs, slots }) => () => vue.h('button', attrs, slots.default?.()) })
  const Input = vue.defineComponent({ props: ['value'], emits: ['update:value'], setup: (props, { attrs, emit }) => () => vue.h('input', { ...attrs, 'data-field': attrs['aria-label'], value: props.value, onInput: value => emit('update:value', value) }) })
  Input.TextArea = Input; Input.Search = Input; Input.Password = Input
  const Shell = vue.defineComponent({ setup: (_p, { slots }) => () => vue.h('shell', [slots.default?.(), slots.content?.()]) })
  const Radio = vue.defineComponent({ props: ['value'], setup: (props, { slots }) => () => vue.h('option', { value: props.value }, slots.default?.()) })
  Radio.Group = vue.defineComponent({ props: ['value'], emits: ['change'], setup: (props, { emit, slots }) => () => vue.h('choices', { value: props.value, onChange: value => emit('change', { target: { value } }) }, slots.default?.()) })
  stubs['ant-design-vue'] = { Input, InputNumber: Input, Select: Shell, Button: UI, Tag: Shell, Alert: Shell, Popover: Shell, Drawer: Shell, Radio, Checkbox: Radio, DatePicker: Input }
  stubs['@ant-design/icons-vue'] = { CheckOutlined: () => null, CloseOutlined: () => null }
  stubs['@vueuse/core'] = { useMediaQuery: () => vue.ref(false), useElementVisibility: () => vue.ref(false), watchOnce: () => () => {} }
  for (const name of ['FormValue', 'FormCanvas', 'FormValueEditor', 'FormRenderer']) {
    const module = { __esModule: true, default: load('components/Form/' + name + '.vue').default }
    stubs['./' + name + '.vue'] = module
    stubs['../Form/' + name + '.vue'] = module
  }
  stubs['./ObjectInputValue.vue'] = { __esModule: true, default: { props: { field: Object, modelValue: null, preserveNumber: Boolean }, emits: ['update:modelValue'],
    setup: (props, { emit }) => () => vue.h('input', { 'data-field': props.field.id, value: props.modelValue, preserveNumber: props.preserveNumber, onInput: value => emit('update:modelValue', value) }) } }
  stubs['./ObjectMemberValue.vue'] = { __esModule: true, default: { props: ['value'], setup: props => () => vue.h('span', String(props.value ?? '')) } }
  const Parameters = load('components/ObjectOverview/ObjectParameters.vue').default
  stubs['./ObjectParameters.vue'] = { __esModule: true, default: Parameters }
  const Component = asPanel ? load('components/ObjectOverview/ObjectOperationPanel.vue').default : Parameters
  const model = vue.ref(initial), events = [], stream = new Subject(), requests = []
  let api, dispatches = 0, confirmations = 0, failConfirm = false
  const runtime = {
    async prepareOperation(request) { requests.push(request); return { id: String(requests.length), request: { ...request, input: { ...request.input, context: 'north-zone' } }, impacts: [object] } },
    confirmOperation(id) { if (failConfirm) throw Error('confirmation rejected'); confirmations++; return { id } },
    executeOperation() { dispatches++; return { events$: stream } },
  }
  const { renderer, root } = createComponentRenderer()
  const action = member(fields)
  const app = renderer.createApp({ render: () => vue.h(Component, asPanel
    ? { member: action, object, binding, runtime: () => runtime, onClose: () => events.push('close') }
    : { ref: value => { api = value }, fields, inlineArrays, modelValue: model.value, 'onUpdate:modelValue': value => { model.value = value } }) })
  app.component('AIcon', Shell)
  app.component('a-button', UI); app.component('a-alert', { props: ['message'], setup: props => () => vue.h('p', props.message) })
  let mounted = true
  const unmount = () => { if (mounted) { app.unmount(); mounted = false } }
  app.mount(root); t.after(unmount)
  const all = predicate => walk(root, predicate)
  const button = label => all(node => node.type === 'button' && textContent(node).includes(label))[0]
  const fieldNode = id => all(node => node.props['data-field-key'] === id)[0]
  async function edit(id, value) {
    const field = fieldNode(id)
    walk(field, node => node.type === 'button')[0].props.onClick(); await flush()
    if (arguments.length > 1) { walk(field, node => node.type === 'input')[0].props.onInput(value); await flush() }
  }
  async function key(id, key) {
    walk(fieldNode(id), node => node.props.onKeydown && String(node.props.class).includes('fw-editor'))[0].props.onKeydown({ key, preventDefault() {}, stopPropagation() {}, target: { closest: () => false } })
    await flush()
  }
  return { ...f, root, model, api: () => api, all, button, edit, key, fieldNode, requests, stream, events, unmount,
    dispatches: () => dispatches, confirmations: () => confirmations, failConfirm: () => { failConfirm = true },
    input: id => all(node => node.type === 'input' && node.props['data-field'] === id)[0] }
}

test('real inline parameters use shared metadata validation before accepting unchanged or active drafts', async t => {
  const h = mountParameters(t, [property('pressure', 'double', { required: true, minimum: 0, maximum: 1 }),
    property('enabled', 'boolean'), { id: 'mode', valueType: { type: 'enum', elements: Array.from({ length: 6 }, (_, n) => ({ value: String(n), text: String(n) })) } }], { enabled: false })
  assert.equal(h.api().accept(), undefined); await flush()
  assert.match(textContent(h.root), /required/)
  await h.edit('pressure', 2)
  assert.equal(h.input('pressure').props['aria-label'], 'pressure')
  assert.equal(h.button('parameterDone'), undefined, 'scalar parameters use the standard inline editor')
  await h.key('pressure', 'Enter')
  assert.equal(h.model.value.pressure, undefined)
  assert.match(textContent(h.root), /maximum/)
  h.input('pressure').props.onInput(0); await flush()
  await h.key('pressure', 'Enter')
  assert.equal(h.model.value.pressure, 0)
  await h.edit('pressure', 0.8)
  await h.key('pressure', 'Escape')
  assert.equal(h.model.value.pressure, 0)
  await h.edit('mode')
  h.all(node => node.type === 'choices')[0].props.onChange('2'); await flush()
  assert.deepEqual(h.api().accept(), { pressure: 0, enabled: false, mode: '2' })
  await flush(); h.model.value = { pressure: 0.3, enabled: false, mode: '1' }; await flush()
  assert.equal(h.api().accept().pressure, 0.3, 'external values replace the previous accepted draft')
})

test('accept preserves untouched parameter types and only applies actual editor changes', async t => {
  const fields = [
    { id: 'enabled', valueType: { type: 'boolean', trueValue: 'true', falseValue: 'false' } },
    { id: 'levels', valueType: { type: 'array', elementType: { type: 'enum', elements: [{ value: '0' }, { value: '1' }] } } },
    property('counter', 'long'), property('index', 'int'),
  ]
  const initial = { enabled: false, levels: [0, 1], counter: 0, index: 0 }
  const h = mountParameters(t, fields, initial)
  const original = h.model.value
  assert.deepEqual(h.api().accept(), initial)
  await flush()
  assert.equal(h.model.value, original, 'no model update for an unchanged confirmation')
  await h.edit('index', 3)
  assert.deepEqual(h.api().accept(), { ...initial, index: 3 })
  await flush()
  assert.deepEqual(h.model.value, { ...initial, index: 3 })
  await h.edit('enabled')
  h.all(node => node.type === 'choices')[0].props.onChange('0'); await flush()
  assert.deepEqual(h.api().accept(), { ...initial, enabled: 'true', index: 3 })
})

test('inline array inputs preserve typed single values and reject an unfilled required list', async t => {
  const list = (id, type) => ({ id, valueType: { type: 'array', elementType: { type } }, expands: { required: true } })
  const fields = [list('channels', 'int'), list('codes', 'string'), list('flags', 'boolean')]
  const initial = { channels: [11], codes: ['00000003'], flags: [false] }
  const h = mountParameters(t, fields, initial, { inlineArrays: true })
  assert.deepEqual(fields.map(({ id }) => h.input(id).props.value), [11, '00000003', false])
  assert.deepEqual(h.api().accept(), initial)
  h.input('channels').props.onInput(0); await flush()
  h.input('codes').props.onInput('00000004'); await flush()
  assert.deepEqual(h.api().accept(), { channels: [0], codes: ['00000004'], flags: [false] })

  const empty = mountParameters(t, [fields[0]], { channels: [] }, { inlineArrays: true })
  assert.equal(empty.api().accept(), undefined)
  assert.deepEqual(empty.model.value.channels, [])
  empty.input('channels').props.onInput(0); await flush()
  assert.deepEqual(empty.api().accept(), { channels: [0] })
})

test('inline numeric arrays reject invalid entries without clamping, rounding or losing precision', async t => {
  const list = (id, elementType, expands) => ({ id, valueType: { type: 'array', elementType }, expands })
  const integers = mountParameters(t, [list('index', { type: 'int' }, { numericRepresentation: 'decimal' })],
    { index: ['0'] }, { inlineArrays: true })
  assert.deepEqual(integers.api().accept(), { index: ['0'] })
  integers.input('index').props.onInput('1.25'); await flush()
  assert.equal(integers.api().accept(), undefined)
  const fields = [list('channels', { type: 'int', min: 1, max: 4 }), list('offset', { type: 'double', scale: 2 }),
    list('counter', { type: 'long' }), list('exact', { type: 'double' }, { numericRepresentation: 'decimal' })]
  const h = mountParameters(t, fields, { channels: [2, 9], offset: [0], counter: ['1'], exact: ['0'] }, { inlineArrays: true })
  assert.equal(h.input('channels').props.preserveNumber, true)
  assert.equal(h.api().accept(), undefined)
  h.all(n => n.type === 'button' && n.props['aria-label']?.startsWith('removeRow'))[0].props.onClick()
  await flush()
  assert.deepEqual(h.model.value.channels, [9])
  assert.equal(h.api().accept(), undefined)
  for (const [key, invalid, valid] of [
    ['channels', ['0', '9', '1.25', '2a', '1.0000000000000001'], '3'],
    ['offset', ['1.001', '1e-3'], '0.75'],
    ['counter', ['9.5', '9223372036854775808', 9007199254740992], '9223372036854775807'],
    ['exact', ['1a'], '0.1234567890123456789'],
  ]) {
    for (const value of invalid) {
      h.input(key).props.onInput(value); await flush()
      assert.equal(h.api().accept(), undefined, key + ' ' + value)
    }
    h.input(key).props.onInput(valid); await flush()
    assert.ok(h.api().accept())
  }
  assert.deepEqual(h.api().accept(), { channels: [3], offset: [0.75], counter: ['9223372036854775807'], exact: ['0.1234567890123456789'] })
})

test('accept keeps defaults, omitted fields and explicit clears distinct', async t => {
  const h = mountParameters(t, [property('index', 'int'), property('note')], { index: 1 })
  assert.deepEqual(h.api().accept(), { index: 1 })
  await flush()
  await h.edit('index', '')
  assert.deepEqual(h.api().accept(), { index: null })
  await flush()
  assert.deepEqual(h.api().accept(), { index: null })
})

test('standard choices and custom structures keep boolean wire values, dates and precise numbers', async t => {
  const fields = [{ id: 'enabled', valueType: { type: 'boolean', trueValue: 1, falseValue: 0 } },
    { id: 'rows', valueType: { type: 'array', elementType: { type: 'object', properties: [property('count', 'int')] } } },
    { id: 'when', valueType: { type: 'date', format: 'timestamp' } }, property('counter', 'long')]
  const h = mountParameters(t, fields, { enabled: 1, rows: [{ count: 0 }], when: 0, counter: '9007199254740993' })
  assert.equal(h.all(node => node.props.class === 'fw-actions').length, 0, 'the operation owns its action bar')
  assert.equal(h.all(node => node.type === 'header').length, 0, 'an unnamed section does not reserve an empty heading')
  await h.edit('enabled')
  h.all(node => node.type === 'choices')[0].props.onChange('1'); await flush()
  assert.equal(h.api().accept().enabled, 0)
  await flush(); await h.edit('rows', [{ count: 0 }, { count: 2 }])
  h.button('parameterDone').props.onClick(); await flush()
  assert.deepEqual(h.api().accept(), { enabled: 0, rows: [{ count: 0 }, { count: 2 }], when: 0, counter: '9007199254740993' })
  await flush(); await h.edit('rows', [{ count: 99 }])
  h.button('cancel').props.onClick(); await flush()
  assert.deepEqual(h.api().accept().rows, [{ count: 0 }, { count: 2 }])
})

test('the model adapter retains enum translations for the standard form editor', () => {
  const f = fixture()
  const { objectFormValueType } = f.load('object-capability/editing.ts')
  const { createMetadataForm } = f.load('components/Form/metadata.ts')
  const valueType = objectFormValueType({ type: 'enum', elements: [{ value: 'ready', text: '就绪', textI18n: { en: 'Ready', ja: '準備完了' } }] })
  const form = createMetadataForm([{ key: 'state', path: ['state'], property: { id: 'state', valueType } }], { state: 'ready' }, { message: key => key })
  assert.equal(form.fields[0].options[0].i18nMessages.label.en, 'Ready')
  assert.equal(form.fields[0].options[0].i18nMessages.label.ja, '準備完了')
})

test('real panel remembers only confirmation, reopens as editable input, and resets without dispatching', async t => {
  const fields = [property('pressure', 'double', { required: true, minimum: 0, maximum: 1 })]
  const h = mountParameters(t, fields, {}, { asPanel: true })
  h.button('reviewOperation').props.onClick(); await flush()
  assert.equal(h.requests.length, 0, 'invalid input cannot prepare')
  await h.edit('pressure', 0.4)
  h.button('reviewOperation').props.onClick(); await flush()
  assert.equal(h.requests.length, 1); assert.equal(h.scope.writes, 0)
  h.button('adjustParameters').props.onClick(); await flush()
  assert.equal(h.scope.writes, 0)
  h.button('reviewOperation').props.onClick(); await flush()
  h.button('confirmOperation').props.onClick(); h.button('confirmOperation').props.onClick(); await flush()
  assert.equal(h.dispatches(), 1); assert.equal(h.confirmations(), 1); assert.equal(h.scope.writes, 1)
  h.stream.error(Error('device unavailable')); await flush()
  assert.ok(h.button('adjustParameters'), 'failed dispatch can return to editing')
  assert.deepEqual(h.memory(object, member(fields), binding).read(), { pressure: 0.4 })
  h.unmount()
  const g = mountParameters(t, fields, {}, { asPanel: true, store: h.store })
  assert.match(textContent(g.root), /restoredParameters/)
  assert.match(textContent(g.root), /0.4/)
  assert.equal(g.requests.length, 0); assert.equal(g.dispatches(), 0)
  g.button('resetParameters').props.onClick(); await flush()
  assert.doesNotMatch(textContent(g.root), /restoredParameters/)
  assert.deepEqual(g.memory(object, member(fields), binding).read(), {})
  assert.equal(g.dispatches(), 0)
})

test('rejected confirmation and closing an edited panel never write input preferences', async t => {
  const h = mountParameters(t, [property('pressure', 'double')], {}, { asPanel: true })
  await h.edit('pressure', 0.5); h.button('reviewOperation').props.onClick(); await flush()
  h.failConfirm(); h.button('confirmOperation').props.onClick(); await flush()
  assert.equal(h.dispatches(), 0); assert.equal(h.scope.writes, 0)
  h.button('closeOperation').props.onClick(); await flush()
  assert.deepEqual(h.events, ['close']); assert.equal(h.scope.writes, 0)
})
