import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createComponentLoader, createComponentRenderer, flush } from './helpers/componentRuntime.mjs'

test('event catalogs preserve original payload semantics and never become value reads or actions', () => {
  const load = createComponentLoader()
  const { objectModelSections } = load('object-capability/modelSections.ts')
  const { objectMembers } = load('object-capability/metadata.ts')
  const event = { id: 'leak', name: '漏水', valueType: { type: 'object', properties: [{ id: 'at', valueType: { type: 'long' }, expands: { semanticRole: 'occurredAt' } }] }, expands: { semanticId: 'water:leak' } }
  const model = { properties: [{ id: 'volume', valueType: { type: 'double', unit: 'm³' }, expands: { valueKind: 'nominal' } }], functions: [{ id: 'close', expands: { functionKind: 'action' } }, { id: 'unknown' }], events: [event] }
  const sections = objectModelSections(model)
  assert.equal(sections.find(section => section.id === 'events').items[0], event)
  assert.equal(sections.find(section => section.id === 'functions').items[0].id, 'unknown')
  assert.deepEqual(objectMembers('device', [{ providerId: 'native', metadata: model }]).map(member => member.ref.kind), ['property', 'action'])
  assert.equal(model.properties[0].expands.valueKind, 'nominal')
})

test('semantic editing changes the original draft extension keys and preserves unknown and nested hints', async t => {
  let fields, change
  const form = { props: ['groups'], emits: ['change'], setup(props, { emit }) { fields = props; change = (key, value) => emit('change', key, value); return () => null } }
  const load = createComponentLoader({ 'vue-i18n': { useI18n: () => ({ t: key => key }) }, '../InlineEditForm/index.vue': { default: form, __esModule: true } })
  const record = vue.reactive({ id: 'value', expands: { custom: false, semanticTypes: ['domain:meter'], presentation: { primary: true, icon: 'Gauge', quality: 'sample.quality' } } })
  const props = vue.reactive({ record, kind: 'field', readonly: false })
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ render: () => vue.h(load('components/Metadata/Semantics.vue').default, props) })
  app.mount(root); t.after(() => app.unmount())
  change('semanticId', 'water:cumulativeVolume'); change('semanticTypes', ['domain:meter', 'observation']); change('observedAt', 'sample.timestamp'); await flush()
  assert.equal(record.expands.semanticId, 'water:cumulativeVolume')
  assert.deepEqual(record.expands.semanticTypes, ['domain:meter', 'observation'])
  assert.deepEqual(record.expands.presentation, { primary: true, icon: 'Gauge', quality: 'sample.quality', observedAt: 'sample.timestamp' })
  assert.equal(record.expands.custom, false)
  change('observedAt', ''); assert.equal(record.expands.presentation.observedAt, undefined)
  props.readonly = true; await flush(); change('semanticId', 'forbidden')
  assert.equal(record.expands.semanticId, 'water:cumulativeVolume')
  assert(fields.groups.every(group => group.fields.every(field => field.readonly)))
})
