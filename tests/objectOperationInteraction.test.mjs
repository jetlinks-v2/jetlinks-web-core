import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { Subject } from 'rxjs'
import { createComponentLoader, createComponentRenderer, flush } from './helpers/componentRuntime.mjs'

const i18n = { useI18n: () => ({ t: (key, values) => key + (values ? JSON.stringify(values) : ''), locale: vue.ref('zh') }) }

test('parameter editing accepts local values, preserves zero and false, and retains other unaccepted drafts', async t => {
  let form, editor, active, value
  const field = () => form.groups[0].fields.find(item => item.key === active.value)
  const Inline = { props: ['groups', 'submit'], emits: ['change'], setup(props, { slots, emit }) {
    form = props; active = vue.ref()
    editor = {
      begin(id) { active.value = id; value = field().value },
      update(next) { value = next; emit('change', active.value, next) },
      async commit() { await props.submit(active.value, value); active.value = undefined },
      cancel() { emit('change', active.value, field().initialValue); active.value = undefined },
    }
    return () => vue.h('parameters', [props.groups[0].fields.map(item => slots.display?.({ field: item })), active.value ? slots.editor?.({ field: field(), value, update: editor.update, commit: editor.commit, cancel: editor.cancel }) : []])
  } }
  const load = createComponentLoader({ 'vue-i18n': i18n, '../InlineEditForm/index.vue': { default: Inline, __esModule: true } })
  const Component = load('components/ObjectOverview/ObjectParameters.vue').default
  const model = vue.ref({ pressure: 0, enabled: false, rows: [{ original: false }] })
  const fields = [
    { id: 'pressure', name: '压力', valueType: { type: 'double', unit: 'MPa' } },
    { id: 'enabled', name: '使能', valueType: { type: 'boolean', trueValue: 1, falseValue: 0 } },
    { id: 'rows', name: '明细', valueType: { type: 'array', elementType: { type: 'object' } } },
  ]
  let api
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ render: () => vue.h(Component, { ref: value => { api = value }, fields, modelValue: model.value, 'onUpdate:modelValue': value => { model.value = value } }) })
  app.component('a-radio-group', { props: ['value'], setup: (_p, { slots }) => () => slots.default?.() })
  app.component('a-radio-button', { props: ['value'], setup: (_p, { slots }) => () => slots.default?.() })
  app.mount(root); t.after(() => app.unmount())
  assert.equal(form.groups[0].fields[0].initialValue, 0)
  assert.equal(form.groups[0].fields[1].initialValue, false)
  editor.begin('pressure'); editor.update(0.5); await flush()
  assert.equal(model.value.pressure, 0, 'typing does not publish the task input before local acceptance')
  editor.cancel(); await flush(); assert.equal(model.value.pressure, 0)
  editor.begin('pressure'); editor.update(0.5); await editor.commit(); await flush()
  assert.equal(model.value.pressure, 0.5)
  editor.begin('enabled'); editor.update(0); await editor.commit(); await flush()
  assert.equal(model.value.enabled, 0, 'the declared false representation stays a number')
  editor.begin('rows'); editor.update([{ original: false }, { count: 0 }]); await flush()
  const snapshot = api.accept(); await flush()
  assert.deepEqual(snapshot.rows, [{ original: false }, { count: 0 }])
  assert.deepEqual(vue.toRaw(model.value), snapshot)
  model.value = { pressure: 3 }; await flush()
  assert.equal(form.groups[0].fields[0].initialValue, 3, 'a genuinely external draft replaces the previous scope')
})

function operation(t, session) {
  const load = createComponentLoader()
  const { useObjectOperation } = load('object-capability/useObjectOperation.ts')
  const binding = vue.ref({ version: 1, operation: { capabilityId: 'pump.start', version: 1 }, input: {
    pressure: { kind: 'literal', value: 0 }, enabled: false, context: { kind: 'parameter', parameterId: 'zone' },
  } })
  const events = []; let state
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ setup() { state = useObjectOperation(binding, () => session, event => events.push(event)); return () => null } })
  app.mount(root); t.after(() => app.unmount())
  return { state, binding, events, unmount: () => app.unmount() }
}

test('review snapshots inputs and actual targets, preserves bindings and re-prepares after adjusting', async t => {
  let calls = 0, dispatches = 0
  const requests = []
  const stream = new Subject()
  const h = operation(t, {
    async prepareOperation(request) { calls++; requests.push(request); return { id: String(calls), request: { ...request, input: { ...request.input, context: 'north-zone' } }, impacts: [{ type: 'device', id: 'pump-1', name: '消防泵1' }] } },
    confirmOperation(id) { return { id } },
    executeOperation() { dispatches++; return { events$: stream } },
  })
  assert.deepEqual(h.state.input.value, { pressure: 0, enabled: false })
  h.state.input.value = { pressure: 0.5, enabled: false, payload: { kind: 'context', label: 'literal business data' } }
  await h.state.prepare()
  assert.equal(requests[0].input.context.kind, 'parameter')
  assert.deepEqual(requests[0].input.payload, { kind: 'literal', value: { kind: 'context', label: 'literal business data' } })
  assert.equal(h.state.prepared.value.request.input.context, 'north-zone')
  h.binding.value = structuredClone(vue.toRaw(h.binding.value)); await flush()
  assert.equal(h.state.prepared.value.id, '1', 'equivalent source reloads keep the draft and preparation')
  h.state.revise(); assert.equal(h.state.prepared.value, undefined)
  assert.equal(h.state.input.value.pressure, 0.5)
  h.state.execute(); assert.equal(dispatches, 0)
  await h.state.prepare(); h.state.execute(); h.state.execute()
  assert.equal(dispatches, 1)
  stream.next({ type: 'warning', error: { message: '设备仅返回受理回执' } })
  stream.next({ type: 'result', result: { accepted: true } }); stream.next({ type: 'completed' }); stream.complete()
  assert.equal(h.state.warningMessage.value, '设备仅返回受理回执')
  assert.deepEqual(h.events.map(event => event.type), ['warning', 'result', 'completed'])
  assert.equal(h.state.impacts.value[0].id, 'pump-1', 'the response retains its actual target')
  assert.equal(h.state.resolvedInput.value.context, 'north-zone', 'the response keeps the frozen effective input')
  assert.equal(requests[1].input.context.kind, 'parameter', 'review does not replace a dynamic binding with a previous result')
})

test('preparation failure keeps input and switching bindings discards late preparation and receipts', async t => {
  let resolve, fail = true
  const stream = new Subject()
  const h = operation(t, {
    prepareOperation(request) { return fail ? Promise.reject(new Error('来源暂不可用')) : new Promise(done => { resolve = () => done({ id: 'old', request, impacts: [] }) }) },
    confirmOperation: () => ({}), executeOperation: () => ({ events$: stream }),
  })
  h.state.input.value = { pressure: 0.3 }; await h.state.prepare()
  assert.equal(h.state.failure.value, '来源暂不可用'); assert.equal(h.state.input.value.pressure, 0.3)
  fail = false; const pending = h.state.prepare()
  h.binding.value = { ...h.binding.value, operation: { capabilityId: 'pump.stop', version: 1 } }; await flush()
  resolve(); await pending
  assert.equal(h.state.prepared.value, undefined)
  const next = h.state.prepare(); resolve(); await next; h.state.execute()
  h.state.reset(); stream.next({ type: 'result', result: 'late' })
  assert.equal(h.state.result.value, undefined); assert.equal(h.events.length, 0)
})

test('changing accepted input invalidates a prepared command and an absent runtime does not report success', async t => {
  const h = operation(t, { prepareOperation: async request => ({ id: 'one', request, impacts: [] }) })
  await h.state.prepare(); h.state.input.value = { pressure: 0.1 }
  assert.equal(h.state.prepared.value, undefined)
  const absent = operation(t, undefined)
  await absent.state.prepare(); assert.equal(absent.state.failed.value, true); assert.equal(absent.state.completed.value, false)
})

test('the operation dialog closes on a different object and keeps an equivalent metadata refresh', async t => {
  const load = createComponentLoader()
  const Dialog = load('components/ObjectOverview/ObjectOperationDialog.vue').default
  const object = vue.ref({ type: 'device', id: 'pump-1' })
  const entry = vue.ref({ selection: { member: { type: 'device', providerId: 'control', kind: 'action', id: 'start' } }, member: { ref: { type: 'device', providerId: 'control', kind: 'action', id: 'start' }, metadata: { inputs: [] } } })
  let closed = 0
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ render: () => vue.h(Dialog, { entry: entry.value, object: object.value, runtime: () => undefined, onClose: () => { closed++ } }) })
  app.mount(root); t.after(() => app.unmount())
  entry.value = structuredClone(vue.toRaw(entry.value)); await flush()
  entry.value = { ...entry.value, member: { ...entry.value.member, ref: Object.fromEntries(Object.entries(entry.value.member.ref).reverse()) } }; await flush()
  assert.equal(closed, 0)
  object.value = { type: 'device', id: 'pump-2' }; await flush()
  assert.equal(closed, 1, 'an open confirmation cannot silently move to another object')
})
