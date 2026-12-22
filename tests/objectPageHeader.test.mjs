import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createDashboardLoader, passthrough } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, textContent, walk } from './helpers/componentRuntime.mjs'

function harness(t, options = {}) {
  const calls = [], opened = [], panels = {}, props = vue.reactive({ items: [], context: {
    object: { type: 'space', id: 'S1', name: 'Place' }, parameters: {}, active: true, preview: false, refreshKey: 0,
  } })
  const model = type => [{ providerId: 'domain', name: 'Original owner', metadata: { functions: [
    { id: 'count', name: 'Count original objects', inputs: [], output: { type: 'int' }, expands: { functionKind: 'query' } },
    { id: 'change', name: 'Change original value', inputs: [{ id: 'value', valueType: { type: 'string' } }], output: { type: 'string' }, expands: { functionKind: 'action' } },
  ] } }]
  const request = {
    async get(url) { calls.push({ url }); return { status: 200, result: await (options.models?.(url) ?? model()) } },
    async post(url, body, config) {
      calls.push({ url, body, config })
      if (options.rejectCommand && url.includes('/commands/')) throw new Error('command rejected')
      return { status: 200, result: url.endsWith('/_resolve') ? { objects: [{ type: body.related?.objectType || body.objectType,
        id: body.related ? 'A1' : body.objectId }], limited: false } : [url.endsWith('/_query') ? 7 : body.value] }
    },
  }
  const panel = kind => vue.defineComponent({ props: ['entry', 'object', 'runtime'], setup: data => () => {
    panels[kind] = data
    return vue.h('section', { 'data-panel': kind }, kind)
  } })
  const stubs = {
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../../data-capability/request': { useDataCapabilityRequest: () => request },
    '../ObjectOverview/ObjectActions.vue': { __esModule: true, default: vue.defineComponent({
      props: ['entries', 'disabled'], emits: ['choose'], setup: (data, { emit }) => () => vue.h('nav', data.entries.map(entry =>
        vue.h('button', { disabled: data.disabled, onClick: () => emit('choose', entry) }, entry.member.name))),
    }) },
    '../ObjectOverview/ObjectOperationDialog.vue': { __esModule: true, default: panel('action') },
    '../ObjectOverview/ObjectDataExplorer.vue': { __esModule: true, default: panel('query') },
  }
  const load = createDashboardLoader(stubs), Header = load('components/ObjectPage/ObjectPageHeader.vue').default
  const { objectCapabilityId } = load('object-capability/metadata.ts')
  function selection(kind, extra = {}) {
    const member = { type: extra.memberType || 'space', providerId: 'domain', kind, id: kind === 'action' ? 'change' : 'count' }
    const object = extra.object || { objectType: 'space', objectSource: { source: 'upper', upperKey: 'object' } }
    const ref = { capabilityId: objectCapabilityId(member), version: 1, config: { object } }
    return { member, object, binding: kind === 'action' ? { version: 1, operation: ref } : { version: 1, source: ref } }
  }
  const view = createComponentRenderer()
  const app = view.renderer.createApp({ render: () => vue.h(Header, { ...props, onOpen: target => opened.push(target) }) })
  for (const tag of ['a-button', 'a-spin']) app.component(tag, passthrough(tag))
  app.mount(view.root); t.after(() => app.unmount())
  return { ...view, props, calls, panels, opened, selection, load, stubs }
}

test('navigation is explicit, validates its full target and never executes a domain command', async t => {
  const h = harness(t)
  h.props.context.profile = { profile: { record: { type: 'record', id: 'A1' } } }
  await flush(); assert.equal(textContent(h.root), '')
  h.props.items = [
    { id: 'open', kind: 'navigation', label: () => 'Open original', target: context => context.profile.profile.record },
    { id: 'missing', kind: 'navigation', label: () => 'Missing', target: () => ({ type: 'record', id: '' }) },
  ]
  await flush()
  assert.equal(textContent(h.root), 'Open original')
  walk(h.root, node => node.type === 'a-button')[0].props.onClick()
  assert.deepEqual(h.opened, [{ type: 'record', id: 'A1' }]); assert.equal(h.calls.length, 0)
  h.props.context.preview = true; await flush()
  walk(h.root, node => node.type === 'a-button')[0].props.onClick()
  assert.equal(h.opened.length, 1)
})

test('original metadata supplies labels; query and action use separate existing runtime paths', async t => {
  const h = harness(t), query = h.selection('query'), action = h.selection('action')
  h.props.items = [{ id: 'query', kind: 'operation', selection: () => query }, { id: 'action', kind: 'operation', selection: () => action }]
  await flush()
  assert.match(textContent(h.root), /Count original objectsChange original value/)
  assert.equal(h.calls.some(call => call.url.includes('/commands/')), false)
  walk(h.root, node => node.type === 'button')[0].props.onClick(); await flush()
  assert.ok(h.panels.query); assert.equal(h.panels.action, undefined)
  const read = await h.panels.query.runtime().query(h.panels.query.entry.selection.binding)
  assert.equal(read.data.value[0], 7)
  assert.equal(h.calls.at(-1).url, '/relation/objects/space/S1/commands/count/_query')
  walk(h.root, node => node.type === 'button')[1].props.onClick(); await flush()
  const runtime = h.panels.action.runtime()
  const prepared = await runtime.prepareOperation({ ...action.binding, input: { value: 'saved' } })
  const confirmed = runtime.confirmOperation(prepared.id, { method: 'ui', confirmedAt: Date.now() })
  const events = []
  await new Promise((resolve, reject) => runtime.executeOperation(confirmed).events$.subscribe({
    next: event => events.push(event), complete: resolve, error: reject
  }))
  assert.deepEqual(events, [{ type: 'result', result: ['saved'] }, { type: 'completed' }])
  assert.equal(h.calls.at(-1).url, '/relation/objects/space/S1/commands/change')
  assert.deepEqual(h.calls.at(-1).body, { value: 'saved' })
})

test('a rejected command never signals successful completion', async t => {
  const h = harness(t, { rejectCommand: true }), action = h.selection('action')
  h.props.items = [{ id: 'action', kind: 'operation', selection: () => action }]
  await flush()
  walk(h.root, node => node.type === 'button')[0].props.onClick()
  await flush()
  const runtime = h.panels.action.runtime()
  const prepared = await runtime.prepareOperation({ ...action.binding, input: { value: 'attempt' } })
  const confirmed = runtime.confirmOperation(prepared.id, { method: 'ui', confirmedAt: Date.now() })
  const events = []
  await assert.rejects(new Promise((resolve, reject) => runtime.executeOperation(confirmed).events$.subscribe({
    next: event => events.push(event), complete: resolve, error: reject
  })), /command rejected/)
  assert.deepEqual(events, [])
})

test('a related member keeps the original root context when the runtime resolves its binding', async t => {
  const h = harness(t), selected = h.selection('query', { memberType: 'asset', object: {
    objectType: 'space', objectSource: { source: 'upper', upperKey: 'object' }, related: { relation: 'owns', objectType: 'asset' },
  } })
  h.props.items = [{ id: 'related', kind: 'operation', selection: () => selected }]
  await flush(); walk(h.root, node => node.type === 'button')[0].props.onClick(); await flush()
  await h.panels.query.runtime().query(selected.binding)
  const resolutions = h.calls.filter(call => call.url.endsWith('/_resolve'))
  assert.ok(resolutions.length >= 2)
  assert.ok(resolutions.every(call => call.body.objectType === 'space' && call.body.objectId === 'S1'))
  assert.equal(h.calls.at(-1).url, '/relation/objects/asset/A1/commands/count/_query')
})

test('an operation binds input from the original profile context without a second input schema', async t => {
  const h = harness(t), selected = h.selection('action')
  h.props.context.profile = { profile: { record: { type: 'record', id: 'A1' } } }
  selected.binding.input = { value: { kind: 'parameter', parameterId: 'profile', path: ['profile', 'record', 'id'] } }
  h.props.items = [{ id: 'change', kind: 'operation', selection: () => selected }]
  await flush(); walk(h.root, node => node.type === 'button')[0].props.onClick(); await flush()
  const prepared = await h.panels.action.runtime().prepareOperation(selected.binding)
  assert.deepEqual(prepared.request.input, { value: 'A1' })
})

test('conflicting IDs, property references and mismatched bindings never become operations', async t => {
  const h = harness(t), selected = h.selection('query')
  h.props.items = [
    { id: 'duplicate', kind: 'navigation', label: () => 'First', target: () => ({ type: 'asset', id: '1' }) },
    { id: 'duplicate', kind: 'navigation', label: () => 'Second', target: () => ({ type: 'asset', id: '2' }) },
    { id: 'property', kind: 'operation', selection: () => ({ ...selected, member: { ...selected.member, kind: 'property' } }) },
    { id: 'mismatch', kind: 'operation', selection: () => ({ ...selected, binding: h.selection('action').binding }) },
  ]
  await flush()
  assert.equal(walk(h.root, node => node.type === 'button').length, 0)
  assert.match(textContent(h.root), /unavailable/)
  assert.equal(h.calls.some(call => call.url.includes('/commands/')), false)
})

test('late metadata from a previous object cannot restore its header entries', async t => {
  let finish
  const h = harness(t, { models: url => url.includes('/S1/') ? new Promise(resolve => { finish = resolve }) : [] })
  h.props.items = [{ id: 'query', kind: 'operation', selection: () => h.selection('query') }]
  await flush()
  h.props.context.object = { type: 'space', id: 'S2' }; await flush()
  finish([{ providerId: 'domain', metadata: { functions: [{ id: 'count', name: 'Stale', expands: { functionKind: 'query' } }] } }])
  await flush()
  assert.doesNotMatch(textContent(h.root), /Stale/)
  assert.equal(walk(h.root, node => node.type === 'button').length, 0)
})
