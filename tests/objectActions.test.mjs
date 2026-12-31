import test from 'node:test'
import assert from 'node:assert/strict'
import { defineComponent, h, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, textContent, walk } from './helpers/componentRuntime.mjs'

function entry(id, name, provider = 'device') {
  const member = { type: 'device', providerId: provider, kind: 'action', id }
  return { selection: { member, binding: { operation: { config: { member } } } }, member: { ref: member, name, sourceName: provider }, state: { status: 'ready' } }
}
function mount(t, initial, panel) {
  const props = ref(initial), events = []; let popup, list, search
  const shell = name => defineComponent({ inheritAttrs: false, setup: (_props, { attrs, slots }) => () => h(name, attrs, slots.default?.()) })
  const Popover = defineComponent({ props: ['open'], emits: ['update:open'], setup(props, { emit, slots }) {
    popup = { props, open: value => emit('update:open', value) }
    return () => h('div', [slots.default?.(), props.open ? slots.content?.() : null])
  } })
  const InputSearch = defineComponent({ props: ['value'], emits: ['update:value'], setup: (_props, { emit }) => {
    search = value => emit('update:value', value); return () => h('input')
  } })
  const StreamList = defineComponent({ props: ['data', 'itemHeight'], setup(props, { slots }) {
    list = props; return () => h('section', props.data.map(row => slots.renderItem(row)))
  } })
  const load = createDashboardLoader({
    'ant-design-vue': { Button: shell('button'), Popover, InputSearch, Empty: shell('empty') },
    'vue-i18n': { useI18n: () => ({ t: (key, args) => args ? `${key}:${args.count}` : key }) },
    '../StreamList/index.vue': { default: StreamList, __esModule: true },
  })
  const Actions = load('components/ObjectOverview/ObjectActions.vue').default
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ setup: () => () => h(Actions, { ...props.value, onChoose: item => events.push(item), onDismiss: () => events.push(null) }, panel && { panel }) })
  app.mount(root); t.after(() => app.unmount())
  return { props, root, events, popup: () => popup, list: () => list, search: value => search(value) }
}

test('large action collections show three neutral entries and expose the complete local catalog on demand', async t => {
  const entries = Array.from({ length: 27 }, (_, i) => entry(String(i), `操作 ${i}`))
  const f = mount(t, { entries })
  assert.equal(walk(f.root, node => node.type === 'button').length, 4)
  assert.equal(f.events.length, 0)
  assert.match(textContent(f.root), /allActions:27/)
  f.popup().open(true); await flush()
  assert.equal(f.list().data.length, 27)
  assert.equal(f.list().itemHeight, 48)
  assert.equal(f.events.length, 0, 'opening discovery does not prepare or execute')
  f.search('操作 26'); await flush()
  assert.deepEqual(f.list().data.map(row => row.entry.selection.member.id), ['26'])
  const row = walk(f.root, node => node.type === 'button' && node.props.class === 'object-actions__choice')[0]
  row.props.onClick(); await flush()
  assert.equal(f.events.length, 1)
  assert.equal(f.events[0].selection.member.id, '26')
  assert.equal(f.popup().props.open, false)
})

test('disabled previews and failed members cannot select actions; equal labels retain explicit provenance', async t => {
  const entries = [entry('read', '读取', 'meter'), entry('read', '读取', 'gateway'), entry('close', '关闭'), entry('start', '启动')]
  entries[2].state.status = 'failed'
  const f = mount(t, { entries, disabled: true })
  const buttons = walk(f.root, node => node.type === 'button')
  assert.ok(buttons.every(node => node.props.disabled))
  assert.match(textContent(f.root), /meter/)
  assert.match(textContent(f.root), /gateway/)
  buttons[0].props.onClick(); assert.equal(f.events.length, 0)
  f.props.value = { entries }; await flush()
  walk(f.root, node => node.type === 'button')[2].props.onClick()
  assert.equal(f.events.length, 0)
  f.popup().open(true); await flush()
  f.props.value = { entries, disabled: true }; await flush()
  assert.equal(f.popup().props.open, false)
})

test('a controlled action stays anchored during review and only its trigger indicates progress', async t => {
  const entries = [entry('start', '启动'), entry('stop', '停止')]
  const f = mount(t, { entries }, () => h('aside', '核对动作'))
  const buttons = () => walk(f.root, node => node.type === 'button')
  const original = buttons()
  original[1].props.onClick()
  f.props.value = { entries, active: entries[1] }
  await flush()
  assert.match(textContent(f.root), /核对动作/)
  f.popup().open(false)
  assert.equal(f.events.at(-1), null)
  f.props.value = { ...f.props.value, loading: true, disabled: true }
  await flush()
  assert.doesNotMatch(textContent(f.root), /核对动作/)
  assert.equal(buttons().length, 2)
  assert.equal(buttons()[0], original[0])
  assert.equal(buttons()[1], original[1])
  assert.deepEqual(buttons().map(node => node.props['aria-busy']), [false, true])
  assert(buttons().every(node => node.props.disabled))
  assert.equal(f.events.length, 2)
})
