import test from 'node:test'
import assert from 'node:assert/strict'
import { h, nextTick, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, textContent, walk } from './helpers/componentRuntime.mjs'

test('compact object choices preserve declared facts and full hints without inventing fields for unknown types', async t => {
  const registry = ref(new Map([['facility', {
    typeId: 'facility', fields: [
      { key: 'enabled', property: 'enabled', label: () => '启用', format: value => ({ text: value ? '是' : '否' }) },
      { key: 'count', property: 'count', label: () => '数量' },
      { key: 'internal', property: 'internal', label: () => '内部', surface: 'detail' },
    ],
  }]]))
  const stubs = { '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry: () => registry } }
  const load = createDashboardLoader(stubs)
  stubs['../SelectOption/index.vue'] = { default: load('components/SelectOption/index.vue').default, __esModule: true }
  const Component = load('components/ObjectOverview/ObjectSelectOption.vue').default
  const props = ref({ type: 'facility', compact: true, row: {
    id: '2129002096344055808', name: '北区消防泵房备用机组与消防供水设施', enabled: false, count: 0, internal: 'hidden',
  } })
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ setup: () => () => h(Component, props.value) })
  app.mount(root); t.after(() => app.unmount())
  const choice = () => walk(root, node => node.props.class?.includes('object-select-option'))[0]
  assert.match(choice().props.class, /is-compact/)
  assert.equal(choice().props.title, '北区消防泵房备用机组与消防供水设施\n2129002096344055808\n启用: 否\n数量: 0')
  assert.ok(!textContent(root).includes('hidden'))
  props.value.hideIdentifier = true
  await nextTick()
  assert.equal(choice().props.title, '北区消防泵房备用机组与消防供水设施\n启用: 否\n数量: 0')
  assert.ok(!textContent(root).includes('2129002096344055808'))
  props.value = { type: 'unknown', compact: false, row: { id: 'asset-01', name: '井盖', state: 'unclassified' } }
  await nextTick()
  assert.doesNotMatch(choice().props.class, /is-compact/)
  assert.equal(choice().props.title, undefined)
  assert.ok(textContent(root).includes('asset-01'))
  assert.ok(!textContent(root).includes('unclassified'))
})
