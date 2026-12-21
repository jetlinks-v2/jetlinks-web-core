import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { of } from 'rxjs'
import { createComponentLoader, createComponentRenderer, flush, textContent, walk, passthrough } from './helpers/componentRuntime.mjs'

function environment() {
  const modules = new Map(), listeners = new Set()
  const registry = { getAllModules: () => modules, onChange(fn) { listeners.add(fn); return () => listeners.delete(fn) } }
  const stubs = { '../utils/module-registry': { moduleRegistry: registry }, '../utils/module-registry-state': { moduleRegistry: registry },
    'vue-i18n': { useI18n: () => ({ t: key => key, locale: vue.ref('en') }) },
    '../../object-capability/operationInputMemory': { operationInputMemory: () => ({ key: '', read: () => ({}), remember() {} }) } }
  const load = createComponentLoader(stubs)
  for (const [id, file] of [['../../field-renderers/FieldRendererDisplay.vue', 'field-renderers/FieldRendererDisplay.vue'],
    ['./ObjectDataView.vue', 'components/ObjectOverview/ObjectDataView.vue'], ['./ObjectOperationPanel.vue', 'components/ObjectOverview/ObjectOperationPanel.vue']])
    stubs[id] = { __esModule: true, default: load(file).default }
  return { modules, listeners, load, update: () => listeners.forEach(fn => fn()) }
}
function mount(t, render) {
  const view = createComponentRenderer(), app = view.renderer.createApp({ render })
  for (const name of ['a-modal', 'a-button', 'a-alert', 'a-tooltip', 'a-tag']) app.component(name, passthrough(name))
  app.config.warnHandler = () => {}; app.mount(view.root); t.after(() => app.unmount())
  return view
}
test('two replaceable business modules share the public value host, category context and masking', async t => {
  const env = environment(), seen = [], category = vue.ref('water')
  const Value = env.load('components/ObjectOverview/ObjectMemberValue.vue').default
  const { useObjectPresentationContext } = env.load('object-capability/useObjectPresentationContext.ts')
  const Display = vue.defineComponent({ props: ['value', 'context'], setup: props => () => {
    seen.push({ value: props.value, context: props.context }); return vue.h('strong', `${props.context.businessTypeId}: ${props.value.total}`)
  } })
  for (const id of ['water', 'electric']) env.modules.set(id, { moduleId: id,
    fieldRenderers: { reading: { valueTypes: ['object'], display: Display } }, objectPresentations: { data: {
      typeId: 'device', businessTypes: [id], fields: [], values: [{ semanticType: 'reading', renderer: `${id}/reading` }],
    } } })
  const metadata = { id: 'value', valueType: { type: 'object', properties: [{ id: 'secret', valueType: { type: 'password' } }] }, expands: { semanticTypes: ['reading'] } }
  const member = { ref: { type: 'device', providerId: 'measurements', kind: 'property', id: 'value' }, metadata }
  const raw = { total: 0, secret: 'PRIVATE' }
  const Page = vue.defineComponent({ setup() { useObjectPresentationContext(() => ({ object: { type: 'device', id: 'D1' }, businessTypeId: category.value })); return () => vue.h(Value, { member, value: raw }) } })
  const view = mount(t, () => vue.h(Page)); await flush()
  assert.match(textContent(view.root), /water: 0/); assert.equal(seen.at(-1).value.secret, '••••••')
  category.value = 'electric'; await flush()
  assert.match(textContent(view.root), /electric: 0/); assert.equal(seen.at(-1).context.subject.id, 'D1')
  assert.equal(raw.secret, 'PRIVATE')
  env.modules.clear(); env.update(); await flush()
  assert.doesNotMatch(textContent(view.root), /electric: 0/)
})
test('public action dialog retains prepare/confirm/execute and ignores obsolete editor replacements', async t => {
  const env = environment(), calls = []
  const Dialog = env.load('components/ObjectOverview/ObjectOperationDialog.vue').default
  env.modules.set('tasks', { moduleId: 'tasks', objectPresentations: { task: { typeId: '*', fields: [], members: [{
    ref: { providerId: 'tasks', kind: 'action', id: 'create' }, editor: () => { throw Error('obsolete') },
  }] } } })
  const member = { ref: { type: 'facility', providerId: 'tasks', kind: 'action', id: 'create' }, name: 'Create task', metadata: { inputs: [], output: { type: 'object' } } }
  const runtime = { async prepareOperation(request) { calls.push('prepare'); return { id: 'P', request, impacts: [{ id: 'F1' }] } },
    confirmOperation(id) { calls.push('confirm'); return { id } }, executeOperation() { calls.push('execute'); return { events$: of({ type: 'result', result: { accepted: true } }, { type: 'completed' }) } } }
  const view = mount(t, () => vue.h(Dialog, { object: { type: 'facility', id: 'F1' }, entry: { member, selection: { binding: { operation: { capabilityId: 'tasks.create' } } } }, runtime: () => runtime }))
  await flush(); assert.deepEqual(calls, ['prepare'])
  walk(view.root, node => node.type === 'a-button' && textContent(node) === 'confirmOperation')[0].props.onClick()
  await flush(); assert.deepEqual(calls, ['prepare', 'confirm', 'execute']); assert.match(textContent(view.root), /operationEnded/)
})
test('read-only relation content and event records preserve provenance and require no writer', async t => {
  const env = environment(), seen = []
  const Link = env.load('components/ObjectOverview/ObjectLinkView.vue').default
  const Record = env.load('components/ObjectOverview/ObjectRecordContent.vue').default
  const { useObjectPresentationContext } = env.load('object-capability/useObjectPresentationContext.ts')
  env.modules.set('evidence', { moduleId: 'evidence', objectPresentations: {
    relation: { typeId: 'device', fields: [], links: [{ relation: { objectType: 'device', id: 'assigned', targetType: 'plan' },
      component: vue.defineComponent({ props: ['link'], setup: props => () => vue.h('strong', props.link.attributes.note) }) }] },
    event: { typeId: 'event-record', fields: [], record: { component: vue.defineComponent({ props: ['record'], setup: props => () => { seen.push(props.record); return vue.h('strong', props.record.name) } }) } },
  } })
  const link = { relationId: 'assigned', related: { type: 'plan', id: 'P1', name: 'Night plan' }, context: { type: 'plan', id: 'P1' }, role: 'primary', record: { type: 'assignment', id: 'A1' }, attributes: { note: 'North zone' } }
  const Page = vue.defineComponent({ setup() { useObjectPresentationContext(() => ({ object: { type: 'device', id: 'D1' } })); return () => [vue.h(Link, { link }),
    vue.h(Record, { record: { id: 'E1', name: 'Door opened', credential: 'PRIVATE' }, typeId: 'event-record', subject: { typeId: 'device', id: 'D1' }, mode: 'detail', metadata: { type: 'object', properties: [{ id: 'credential', valueType: { type: 'password' } }] } })] } })
  const view = mount(t, () => vue.h(Page)); await flush()
  assert.match(textContent(view.root), /Night plan/); assert.match(textContent(view.root), /primary/); assert.match(textContent(view.root), /North zone/)
  assert.match(textContent(view.root), /Door opened/); assert.equal(seen.at(-1).credential, '••••••')
  env.modules.clear(); env.update(); await flush()
  assert.match(textContent(view.root), /Night plan/); assert.doesNotMatch(textContent(view.root), /North zone/)
})

test('relation links and extension navigation respect the same host restrictions', async t => {
  const env = environment(), opened = [], state = vue.reactive({ preview: true, active: true, interactive: true })
  const Link = env.load('components/ObjectOverview/ObjectLinkView.vue').default
  const { useObjectPresentationContext } = env.load('object-capability/useObjectPresentationContext.ts')
  const link = { relationId: 'assigned', related: { type: 'plan', id: 'P1' } }
  const extension = vue.defineComponent({ emits: ['open'], setup: (_, { emit }) =>
    () => vue.h('button', { onClick: () => emit('open', link.related) }) })
  env.modules.set('plans', { moduleId: 'plans', objectPresentations: { assigned: { typeId: 'device', fields: [],
    links: [{ relation: { objectType: 'device', id: 'assigned', targetType: 'plan' }, component: extension }] } } })
  const Page = vue.defineComponent({ setup() {
    useObjectPresentationContext(() => ({ object: { type: 'device', id: 'D1' }, preview: state.preview, active: state.active }))
    return () => vue.h(Link, { link, interactive: state.interactive, onOpen: value => opened.push(value) })
  } })
  const { root } = mount(t, () => vue.h(Page))
  const click = type => walk(root, node => node.type === type)[0].props.onClick()
  await flush()
  click('a-button'); click('button')
  state.preview = false; state.active = false; await flush()
  click('a-button'); click('button')
  state.active = true; state.interactive = false; await flush()
  click('button')
  assert.deepEqual(opened, [])
  state.interactive = true; await flush()
  click('a-button'); click('button')
  assert.deepEqual(opened, [link.related, link.related])
})

test('section extensions share restrictive host context and related objects keep their own category', async t => {
  const env = environment(), seen = [], preview = vue.ref(true), opened = [], invoked = []
  const Body = env.load('components/ObjectOverview/ObjectSectionBody.vue').default
  const { useObjectPresentationContext } = env.load('object-capability/useObjectPresentationContext.ts')
  const section = { id: 'readings', label: () => 'Readings', component: vue.defineComponent({ props: ['context'], emits: ['open', 'invoke'], setup: (props, { emit }) => () => {
    seen.push(props.context)
    return vue.h('button', { onClick() { emit('open', { type: 'device', id: 'D2' }); emit('invoke', {}) } }, 'Inspect')
  } }) }
  const Page = vue.defineComponent({ setup() {
    useObjectPresentationContext(() => ({ object: { type: 'device', id: 'D1' }, businessTypeId: 'water', preview: preview.value, readonly: true }))
    return () => vue.h(Body, { object: { type: 'device', id: 'D2' }, section, entries: [], preview: false,
      onOpen: value => opened.push(value), onInvoke: value => invoked.push(value) })
  } })
  const view = mount(t, () => vue.h(Page)); await flush()
  assert.equal(seen.at(-1).businessTypeId, undefined); assert.equal(seen.at(-1).preview, true)
  walk(view.root, node => node.type === 'button')[0].props.onClick()
  assert.equal(opened.length, 0); assert.equal(invoked.length, 0)
  preview.value = false; await flush()
  walk(view.root, node => node.type === 'button')[0].props.onClick()
  assert.equal(opened.length, 1); assert.equal(invoked.length, 0)
})

test('historical and aggregate value hosts expose the actual read mode without re-reading', async t => {
  const seen = [], mode = vue.ref('history')
  const refs = { access: vue.ref({ history: 'past', aggregate: 'stats', operations: [] }), analysis: vue.ref(),
    objectTypes: vue.ref([]), valueType: vue.ref({ type: 'double' }), range: vue.ref(), mode,
    operation: vue.ref(), intervalSeconds: vue.ref(1), input: vue.ref({}), busy: vue.ref(false), failed: vue.ref(false),
    hasMore: vue.ref(false), result: vue.ref({ values: [] }), samples: vue.ref([{ timestamp: 100, value: 0 }]), charts: vue.ref([]) }
  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key, locale: vue.ref('en') }) },
    '../../object-capability/useObjectDataQuery': { useObjectDataQuery: () => refs },
    '../JlDrawerShell/index.vue': { __esModule: true, default: passthrough('drawer') },
    '../RuntimeDiagnostics': { HistoryMetricCharts: () => null, HistoryRangeControl: () => null },
    './ObjectDataView.vue': { __esModule: true, default: vue.defineComponent({ props: ['context', 'value'], setup: props => () => { seen.push(props); return vue.h('span', String(props.value)) } }) },
  })
  const Explorer = load('components/ObjectOverview/ObjectDataExplorer.vue').default
  const view = createComponentRenderer(), app = view.renderer.createApp({ render: () => vue.h(Explorer, {
    object: { type: 'device', id: 'D1' }, entry: { member: { name: 'Reading' } }, runtime: () => undefined }) })
  app.component('a-table', vue.defineComponent({ props: ['dataSource'], setup: (props, { slots }) => () => props.dataSource.map(record => slots.bodyCell?.({ column: { key: 'value' }, record })) }))
  app.config.warnHandler = () => {}; app.mount(view.root); t.after(() => app.unmount())
  await flush(); assert.equal(seen.at(-1).context.mode, 'history'); assert.equal(seen.at(-1).context.readonly, true)
  assert.equal(seen.at(-1).value, 0)
  mode.value = 'aggregate'; await flush(); assert.equal(seen.at(-1).context.mode, 'aggregate')
})
