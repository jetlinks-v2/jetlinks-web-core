import test from 'node:test'
import assert from 'node:assert/strict'
import { defineComponent, h, ref } from 'vue'
import { createDashboardLoader, passthrough } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, walk, textContent } from './helpers/componentRuntime.mjs'

function components(api = {}) {
  const stubs = {
    'vue-i18n': { useI18n: () => ({ t: key => key, locale: ref('en') }) },
    './api': { objectCapabilitiesApi: () => api },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry() {} },
  }
  const load = createDashboardLoader(stubs)
  const Link = load('components/ObjectOverview/ObjectLinkView.vue').default
  stubs['./ObjectLinkView.vue'] = { default: Link, __esModule: true }
  stubs['./ObjectReferenceDisplay.vue'] = { default: load('components/ObjectOverview/ObjectReferenceDisplay.vue').default, __esModule: true }
  return { Link, Browser: () => load('components/ObjectOverview/ObjectAssociationBrowser.vue').default }
}

function mount(t, Component, props) {
  const { renderer, root } = createComponentRenderer(), app = renderer.createApp({ setup: () => () => h(Component, props) })
  for (const name of ['a-select', 'a-spin', 'a-list-item', 'a-button', 'a-tag', 'a-tooltip']) app.component(name, passthrough(name))
  app.component('a-list', defineComponent({ props: ['dataSource'], setup: (props, { slots }) => () => h('list', props.dataSource.map(item => slots.renderItem({ item }))) }))
  app.config.warnHandler = () => {}; app.mount(root); t.after(() => app.unmount())
  return root
}

test('association rows retain distinct owners and navigation when role links have no source record', async t => {
  const target = { type: 'device', id: 'R001', name: '北区巡检机器人' }
  const owners = [{ type: 'plan', id: 'night', name: '北区夜间巡逻' }, { type: 'plan', id: 'backup', name: '南区备用计划' }]
  const contexts = owners.map((owner, index) => ({ type: 'space', id: `S${index}`, name: index ? '南区' : '北区' }))
  const rows = owners.map((owner, index) => ({ id: owner.id, usageId: 'patrol', owner, target, name: target.name,
    link: { relationId: 'executor', related: target, role: index ? 'execution:backup' : 'execution:primary', context: contexts[index] } }))
  const opened = [], calls = []
  const { Browser } = components({ associationEndpoints: async () => [{ usageId: 'patrol', ownerType: 'plan' }],
    associationReferences: async query => { calls.push(query); return { data: rows } } })
  const root = mount(t, Browser(), { object: target, onOpen: object => opened.push(object) }); await flush()
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].target, target)
  for (const owner of owners) {
    const button = walk(root, node => node.type === 'a-button' && textContent(node) === owner.name)[0]
    assert.ok(button, `owner ${owner.id} must remain visible`); button.props.onClick()
  }
  const related = walk(root, node => node.type === 'a-button' && textContent(node) === target.name)
  assert.equal(related.length, 2); related[0].props.onClick()
  walk(root, node => node.type === 'a-button' && textContent(node) === contexts[0].name)[0].props.onClick()
  assert.deepEqual(opened, [...owners, target, contexts[0]])
  assert.ok(textContent(root).includes('execution:primary')); assert.ok(textContent(root).includes('execution:backup'))
})

test('only an explicitly open validity is shown as open-ended', t => {
  const { Link } = components(), related = { type: 'device', id: 'R001' }
  const unknown = mount(t, Link, { link: { relationId: 'executor', related, validity: { from: 1000 } } })
  assert.equal(textContent(unknown).includes('participationValidity'), false)
  assert.equal(textContent(unknown).includes('participationOpenEnd'), false)
  const open = mount(t, Link, { link: { relationId: 'executor', related, validity: { from: 1000, to: null } } })
  assert.ok(textContent(open).includes('participationValidity')); assert.ok(textContent(open).includes('participationOpenEnd'))
  const finite = mount(t, Link, { link: { relationId: 'executor', related, validity: { from: 1000, to: 2000 } } })
  assert.ok(textContent(finite).includes('participationValidity')); assert.equal(textContent(finite).includes('participationOpenEnd'), false)
  const wire = mount(t, Link, { link: { relationId: 'executor', related, validity: { from: 1000, openEnd: true } } })
  assert.ok(textContent(wire).includes('participationOpenEnd'))
})
