import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createDashboardLoader, passthrough } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, walk, textContent } from './helpers/componentRuntime.mjs'

function harness(t, parent) {
  const modules = new Map(), listeners = new Set(), opened = [], received = [], disposed = []
  const registry = { getAllModules: () => modules, onChange(fn) { listeners.add(fn); return () => listeners.delete(fn) } }
  const load = createDashboardLoader({ '../utils/module-registry-state': { moduleRegistry: registry }, 'vue-i18n': { useI18n: () => ({ t: key => key }) } })
  const Host = load('components/ObjectPage/ObjectPageHost.vue').default
  const props = vue.reactive({ pageRef: 'facility.summary', object: { type: 'device', id: 'pump-1' }, businessTypeId: 'fireFacility', parameters: { zone: '北区' }, active: true })
  let allowed = true
  const Page = vue.defineComponent({ props: ['object', 'businessTypeId', 'parameters', 'active', 'preview', 'refreshKey', 'profile'], emits: ['open', 'dirty-change'], setup(props, { expose, emit }) {
    const id = props.object.id
    vue.onUnmounted(() => disposed.push(id))
    expose({ beforeLeave: () => allowed })
    return () => { received.push({ ...props }); return vue.h('button', { onClick: () => { emit('open', props.object); emit('dirty-change', true) } }, props.object.id) }
  } })
  const publish = (definition = { component: Page }) => { modules.set('facility', { moduleId: 'facility', objectPages: { 'facility.summary': { name: () => '设施概览', ...definition } } }); listeners.forEach(fn => fn()) }
  const view = createComponentRenderer(), host = vue.ref()
  const app = view.renderer.createApp({ setup() {
    if (parent) load('object-capability/useObjectPresentationContext.ts').useObjectPresentationContext(() => parent)
    return () => vue.h(Host, { ...props, ref: host, onOpen: object => opened.push(object) })
  } })
  for (const name of ['a-alert', 'a-button', 'a-space', 'a-skeleton']) app.component(name, passthrough(name))
  app.mount(view.root); t.after(() => app.unmount())
  return { ...view, props, load, modules, listeners, opened, received, disposed, host, publish, allow: value => { allowed = value } }
}

test('page collisions are order independent and applicability keeps original identity separate from business type', () => {
  const { objectPageRegistry, objectPageApplies, defaultObjectPage } = createDashboardLoader()('object-capability/pages.ts')
  const page = { name: () => '消防设施', component: {}, objectTypes: ['device'], businessTypes: ['fireFacility'] }
  const a = { moduleId: 'a', objectPages: { summary: page, healthy: page } }, b = { moduleId: 'b', objectPages: { summary: page } }
  for (const modules of [[a, b], [b, a]]) {
    const result = objectPageRegistry(modules)
    assert.equal(result.has('summary'), false); assert.equal(result.has('healthy'), true)
    assert.equal(objectPageApplies(result.get('healthy'), { objectType: 'device', businessTypeId: 'fireFacility' }), true)
    assert.equal(objectPageApplies(result.get('healthy'), { objectType: 'fireFacility' }), false)
    assert.equal(objectPageApplies(result.get('healthy'), { objectType: 'device', businessTypeId: 'waterMeter' }), false)
  }
  const defaults = [
    { ...page, id: 'device', moduleId: 'a', default: true, businessTypes: ['fireFacility'] },
    { ...page, id: 'water', moduleId: 'b', businessTypes: ['waterMeter'], default: true },
  ]
  assert.equal(defaultObjectPage(defaults, { objectType: 'device', businessTypeId: 'fireFacility' })?.id, 'device')
  assert.equal(defaultObjectPage(defaults, { objectType: 'device', businessTypeId: 'waterMeter' })?.id, 'water')
  assert.equal(defaultObjectPage([{ ...page, id: 'one', moduleId: 'a', default: true }, { ...page, id: 'two', moduleId: 'b', default: true }], { objectType: 'device' }), undefined)
  assert.equal(defaultObjectPage(defaults, { objectType: 'product' }), undefined)
})

test('profile pages match provider and stable key independently of type applications', async t => {
  const h = harness(t)
  const { objectPageRegistry, businessProfilePages } = h.load('object-capability/pages.ts')
  const page = { name: () => 'Profile', component: {} }
  const match = { providerId: 'fire', profileKeys: ['archive'] }
  const registry = objectPageRegistry([{ moduleId: 'fire', objectPages: {
    workbench: page, profile: { ...page, businessProfile: match },
    wrongProvider: { ...page, businessProfile: { ...match, providerId: 'property' } },
    wrongKey: { ...page, businessProfile: { ...match, profileKeys: ['another'] } },
    wrongObject: { ...page, objectTypes: ['space'], businessProfile: match },
  } }])
  const context = { objectType: 'device', profile: { providerId: 'fire', profileKey: 'archive' } }
  assert.deepEqual(businessProfilePages(registry.values(), context).map(page => page.id), ['profile'])
  assert.deepEqual(businessProfilePages(registry.values(), { objectType: 'device', businessTypeId: 'archive' }), [])
  h.props.profile = { profile: { id: 'record-1', providerId: 'fire', profileKey: 'archive', record: { type: 'fire-archive', id: 'record-1' } } }
  h.publish({ businessProfile: match, component: vue.defineComponent({
    props: ['profile'], setup: props => () => { h.received.push(props.profile); return vue.h('div') },
  }) }); await flush()
  assert.equal(h.received.at(-1).profile.record.id, 'record-1')
  assert.equal(h.received.at(-1).save, undefined)
})

test('late page registration, context, refresh, leave protection and withdrawal use the same host', async t => {
  const h = harness(t)
  assert.equal(walk(h.root, node => node.props.message === 'unavailable').length, 1)
  h.publish(); await flush()
  assert.equal(h.received.at(-1).object.id, 'pump-1')
  assert.equal(h.received.at(-1).businessTypeId, 'fireFacility')
  assert.equal(h.received.at(-1).parameters.zone, '北区')
  h.allow(false); assert.equal(await h.host.value.beforeLeave(), false)
  h.allow(true); assert.equal(await h.host.value.beforeLeave(), true)
  h.host.value.refresh(); await flush(); assert.equal(h.received.at(-1).refreshKey, 1)
  h.props.active = false; await flush(); assert.equal(h.received.at(-1).active, false)
  h.props.object = { type: 'device', id: 'pump-2' }; await flush()
  assert.ok(h.disposed.includes('pump-1')); assert.equal(h.received.at(-1).refreshKey, 0)
  h.modules.clear(); h.listeners.forEach(fn => fn()); await flush()
  assert.equal(walk(h.root, node => node.props.message === 'unavailable').length, 1); assert.equal(h.props.pageRef, 'facility.summary')
})

test('preview is explicit and suppresses host navigation', async t => {
  const h = harness(t); h.publish(); await flush()
  walk(h.root, node => node.type === 'button')[0].props.onClick(); assert.equal(h.opened.length, 1)
  h.props.preview = true; await flush()
  walk(h.root, node => node.type === 'button')[0].props.onClick(); assert.equal(h.opened.length, 1)
  assert.equal(h.received.at(-1).preview, true)
})

test('a nested page cannot loosen a read-only or paused parent', async t => {
  const parent = vue.reactive({ readonly: true, active: true })
  const h = harness(t, parent)
  h.props.preview = false
  h.publish()
  await flush()
  const open = () => walk(h.root, node => node.type === 'button')[0].props.onClick()
  assert.equal(h.received.at(-1).preview, true)
  open()
  parent.readonly = false
  parent.active = false
  await flush()
  assert.equal(h.received.at(-1).active, false)
  open()
  assert.equal(h.opened.length, 0)
  parent.active = true
  await flush()
  open()
  assert.equal(h.opened.length, 1)
})

test('an asynchronous page failure can retry and does not silently replace the saved page', async t => {
  const h = harness(t); let tries = 0
  const page = vue.defineAsyncComponent(() => ++tries === 1 ? Promise.reject(Error('module unavailable')) : Promise.resolve(vue.defineComponent({ render: () => vue.h('p', 'Recovered') })))
  h.publish({ component: page }); await flush(); await flush()
  assert.equal(walk(h.root, node => node.props.message === 'failed').length, 1)
  h.host.value.refresh(); await flush(); await flush()
  assert.match(textContent(h.root), /Recovered/); assert.equal(tries, 2)
  assert.equal(h.props.pageRef, 'facility.summary')
})

test('unmount removes page discovery listeners', async t => {
  const h = harness(t); h.publish(); await flush()
  assert.equal(h.listeners.size, 1)
  // Test teardown unmounts the real host; child lifecycle is asserted on withdrawal here.
  h.modules.clear(); h.listeners.forEach(fn => fn()); await flush(); assert.ok(h.disposed.includes('pump-1'))
  t.after(() => assert.equal(h.listeners.size, 0))
})
