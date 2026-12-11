import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createDashboardLoader, passthrough } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, textContent, walk } from './helpers/componentRuntime.mjs'

test('a business page consumes metric display and operations through public object components only', async t => {
  const modules = new Map(), listeners = new Set(), rendered = [], operations = []
  const registry = { getAllModules: () => modules, onChange(fn) { listeners.add(fn); return () => listeners.delete(fn) } }
  const load = createDashboardLoader({ '../utils/module-registry-state': { moduleRegistry: registry }, 'vue-i18n': { useI18n: () => ({ t: key => key }) } })
  const Value = load('components/ObjectOverview/ObjectMemberValue.vue').default
  const Dialog = load('components/ObjectOverview/ObjectOperationDialog.vue').default
  const result = { ref: { type: 'area', providerId: 'metric', kind: 'property', id: 'energy' }, metadata: { valueType: { type: 'double', unit: 'kWh' } } }
  const action = { ref: { type: 'area', providerId: 'metric', kind: 'action', id: 'recompute' }, metadata: { inputs: [] } }
  const runtime = () => ({ prepareOperation() { throw Error('no automatic operation') } })
  const Display = vue.defineComponent({ props: ['value', 'member'], setup: props => () => { rendered.push(props.value); return vue.h('strong', `${props.value} ${props.member.metadata.valueType.unit}`) } })
  const Editor = vue.defineComponent({ props: ['member', 'runtime'], emits: ['operation'], setup: (props, { emit }) => () => vue.h('button', { onClick: () => { assert.equal(props.runtime, runtime); emit('operation', { type: 'completed' }) } }, 'Recompute') })
  const value = vue.ref(0), ref = vue.ref(result), view = createComponentRenderer()
  const app = view.renderer.createApp({ setup: () => () => [vue.h(Value, { member: ref.value, value: value.value }), vue.h(Dialog, { object: { type: 'area', id: 'north' }, entry: { member: action, selection: { binding: {} } }, runtime, onOperation: event => operations.push(event) })] })
  for (const name of ['a-modal', 'a-button', 'a-alert']) app.component(name, passthrough(name))
  app.mount(view.root); t.after(() => app.unmount())
  modules.set('metrics', { moduleId: 'metrics', objectPresentations: { metric: { typeId: '*', fields: [], members: [
    { ref: { ...result.ref, type: undefined }, component: Display }, { ref: { ...action.ref, type: undefined }, editor: Editor }
  ] } } }); listeners.forEach(fn => fn()); await flush()
  assert.match(textContent(view.root), /0 kWh/); assert.equal(operations.length, 0)
  walk(view.root, node => node.type === 'button')[0].props.onClick(); assert.equal(operations.length, 1)
  const secret = { password: 'hidden', nested: [{ token: 'private' }], total: 0 }
  ref.value = { ...result, metadata: { valueType: { type: 'object', properties: [
    { id: 'password', valueType: { type: 'password' } }, { id: 'nested', valueType: { type: 'array', elementType: { type: 'object', properties: [{ id: 'token', valueType: { type: 'password' } }] } } }
  ] } } }; value.value = secret; await flush()
  assert.deepEqual(rendered.at(-1), { password: '••••••', nested: [{ token: '••••••' }], total: 0 })
  assert.equal(secret.password, 'hidden')
  modules.clear(); listeners.forEach(fn => fn()); await flush()
  assert.equal(textContent(view.root).includes('Recompute'), false)
})
